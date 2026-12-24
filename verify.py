"""Runs every acceptance check in SPEC.md from a clean state. Exits 0 only if all of them pass.

    python verify.py          all checks, at the sizes SPEC.md asks for
    python verify.py --fast   the same checks with fewer random orders, for CI. It says so and is not the acceptance run.
"""
import json, shutil, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "tools"))
from common import LEAN, RESULTS, ROOT, run  # noqa: E402

FAST = "--fast" in sys.argv
AGREE, FUZZ = (20_000, 5_000) if FAST else (1_000_000, 100_000)
SHOPS = ["medusa", "vendure", "evershop"]
FINISHED = ["README.md", "REPORT.md", "INTERVIEW.md", "LICENSE", "PLAN.md", "PRIOR-ART.md", "DECISIONS.md", "SPEC-MAP.md",
            "docs/differences.svg", ".github/workflows/ci.yml"]
rows = []


def report(name, ok, measured):
    rows.append(ok)
    if FAST and name[:2] in ("4.", "5."):
        name = f"[reduced size] {name}"
    print(f"{'PASS' if ok else 'FAIL'}  {name}\n      {measured}", flush=True)


def must(args, cwd=ROOT):
    code, out = run(args, cwd=cwd, timeout=1800)
    if code:
        print(out[-3000:])
    return code == 0, out


def load(name):
    p = RESULTS / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def install():
    """Exact versions from the lock files. A folder that already matches its lock file is left alone."""
    def one(d):
        marker, lock = d / "node_modules" / ".package-lock.json", d / "package-lock.json"
        want = {k: v.get("version") for k, v in json.loads(lock.read_text(encoding="utf-8"))["packages"].items() if k and not v.get("optional")}
        if marker.exists():
            have = {k: v.get("version") for k, v in json.loads(marker.read_text(encoding="utf-8"))["packages"].items()}
            if all(have.get(k) == v for k, v in want.items()):
                return True
        return must(["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"], cwd=d)[0]
    with ThreadPoolExecutor(4) as pool:
        return all(pool.map(one, [ROOT / "packages" / "engine", *(ROOT / "shops" / s for s in SHOPS)]))


def main():
    start = time.time()
    print(f"PaisaProof acceptance checks{' (FAST: reduced sizes, not the acceptance run)' if FAST else ''}\n", flush=True)
    shutil.rmtree(LEAN / ".lake", ignore_errors=True)
    if (LEAN / ".lake").exists():   # an old executable would make the later checks meaningless
        print("FAIL  the old build in lean/.lake cannot be deleted. Stop any program that uses the engine, such as web/server.ts.")
        return 1
    for n in ["audit.json", "mutants.json", "agree.json", "fuzz.json", "findings.json"]:   # made again from nothing
        (RESULTS / n).unlink(missing_ok=True)
    if not install():
        print("FAIL  npm packages could not be installed")
        return 1

    from audit import audit
    from mutants import mutants
    from specmap import specmap
    built, out = must(["lake", "build"], cwd=LEAN)
    a = audit() if built else {"problems": ["lake build failed"], "theorems": 0, "files": 0}
    report("1. lake build succeeds; no sorry, admit, native_decide or unexpected axiom", built and not a["problems"],
           f"{a['theorems']} theorems audited, {a['files']} Lean files scanned, {len(a['problems'])} problems {a['problems'][:3] or ''}")
    s = specmap()
    report("2. every theorem has a plain-English line in SPEC-MAP.md that links to it", not s["problems"],
           f"{s['linked']} of {s['theorems']} theorems linked, {s['promises']} of 5 promises covered {s['problems'][:3] or ''}")

    m = mutants()
    covered = m["theoremsCovered"]
    report("3. for each theorem, a deliberately broken engine is caught",
           m["realEnginePasses"] and m["caught"] == m["mutants"] and covered == ["T1", "T2", "T3", "T4", "T5"],
           f"{m['caught']} of {m['mutants']} broken engines caught (proof fails and a counterexample order is found), theorems covered: {' '.join(covered)}, real engine passes: {m['realEnginePasses']}")

    tests, tout = must(["node", "--test", "test/engine.test.ts"], cwd=ROOT / "packages" / "engine")
    ran, _ = must(["node", "scripts/agree.ts", AGREE], cwd=ROOT / "packages" / "engine")
    g = load("agree.json") if ran else {}
    report("4. the TypeScript package and the Lean executable agree on 1,000,000 random orders",
           tests and ran and g.get("differ") == 0 and g.get("orders", 0) >= AGREE,
           f"{g.get('orders', 0):,} orders compared, {g.get('differ', '?')} differences, package tests {'passed' if tests else 'FAILED'}")

    ran, _ = must(["node", "fuzz/run.mjs", FUZZ])
    f = load("fuzz.json") if ran else {}
    ok = ran and all(f.get(k, {}).get("orders", 0) >= FUZZ and sum(f[k]["classes"].values()) == f[k]["orders"]
                     and f[k]["classes"]["shopError"] == 0 for k in SHOPS)
    report("5. at least 100,000 orders against each of three shops, differences counted by class", ok,
           "\n      ".join(f"{k} {v['version']}: {v['orders']:,} orders; " + ", ".join(f"{c} {n:,}" for c, n in {**v['classes'], **v['flags']}.items())
                           for k, v in f.items()) or "no results")

    ran, _ = must(["node", "findings/reproduce.mjs"])
    r = load("findings.json") if ran else {}
    claims = r.get("claims", [])
    report("6. each claimed bug has a minimal order, expected and actual amounts, and a reproduction on an unmodified install",
           ran and all(c["reproduced"] and c["minimal"] and c["packageUnmodified"] for c in claims),
           f"{sum(c['reproduced'] for c in claims)} of {len(claims)} claimed bugs reproduced"
           + "".join(f"\n      {c['shop']} {c['version']}: {c['title']}: expected {c['expected']}, actual {c['actual']}" for c in claims))

    code, out = run([sys.executable, "tools/report.py", "--check"])
    report("Extra: every generated number in README.md, TRIAGE.md and the chart matches results/", code == 0, out.strip())
    missing = [p for p in FINISHED if not (ROOT / p).exists()]
    report("Extra: every file CLAUDE.md asks for exists", not missing, f"{len(FINISHED) - len(missing)} of {len(FINISHED)} present {missing or ''}")
    print(f"\n{sum(rows)} of {len(rows)} passed in {time.time() - start:.0f} s")
    return 0 if all(rows) else 1


if __name__ == "__main__":
    sys.exit(main())
