"""Check 3: for each theorem, a broken engine must break the proof AND have a concrete order on which the theorem is false."""
import json, re, shutil, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from common import LEAN, ROOT, run, save

ORDERS = 3000


def try_engine(m):
    """m is a mutant, or None for the real engine."""
    work = Path(tempfile.mkdtemp(prefix="paisaproof-"))
    try:
        shutil.copytree(LEAN, work / "lean", ignore=shutil.ignore_patterns(".lake"))
        here, model = work / "lean", work / "lean" / "PaisaProof" / "Model.lean"
        if m:
            text = model.read_text(encoding="utf-8")
            if text.count(m["find"]) != 1:
                return {"name": m["name"], "error": f"pattern found {text.count(m['find'])} times"}
            model.write_text(text.replace(m["find"], m["replace"]), encoding="utf-8", newline="\n")
        code, out = run(["lake", "build", "PaisaProof.Props"], cwd=here)
        if code:
            return {"name": m["name"] if m else "real engine", "error": "does not compile: " + out[-400:]}
        found = {}
        for t in ([m["theorem"]] if m else ["T1", "T2", "T3", "T4", "T5"]):
            code, out = run(["lake", "env", "lean", "--run", "Refute.lean", t, ORDERS], cwd=here)
            found[t] = out.strip() if code == 0 else "error: " + out[-300:]
        code, out = run(["lake", "build", "PaisaProof.Theorems"], cwd=here)
        failed = sorted(set(re.findall(r"error: (\S*?(?:Lemmas|Theorems)\.lean):\d+", out)))
        if not m:
            return {"name": "real engine", "proofsHold": code == 0, "counterexamples": found}
        ce = found[m["theorem"]]
        return {"name": m["name"], "theorem": m["theorem"], "breaks": m["breaks"], "proofFails": code != 0 and bool(failed),
                "failsIn": failed, "counterexample": ce if ce.startswith("order ") else None}
    finally:
        shutil.rmtree(work, ignore_errors=True)


def mutants():
    jobs = [None] + json.loads((ROOT / "mutants" / "mutants.json").read_text(encoding="utf-8"))
    with ThreadPoolExecutor(4) as pool:
        real, *rest = pool.map(try_engine, jobs)
    ok = real.get("proofsHold") and all(v == "none" for v in real["counterexamples"].values())
    caught = [r for r in rest if r.get("proofFails") and r.get("counterexample")]
    result = {"realEnginePasses": bool(ok), "mutants": len(rest), "caught": len(caught),
              "theoremsCovered": sorted({r["theorem"] for r in caught}), "real": real, "details": rest}
    save("mutants.json", result)
    return result


if __name__ == "__main__":
    r = mutants()
    print(json.dumps(r, indent=1, ensure_ascii=False))
    sys.exit(not (r["realEnginePasses"] and r["caught"] == r["mutants"]))
