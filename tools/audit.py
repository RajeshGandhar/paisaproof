"""Check 1: the sources hold no escape hatch, and every promised theorem rests only on Lean's three standard axioms."""
import re, sys
from common import LEAN, run, save

ALLOWED = {"propext", "Classical.choice", "Quot.sound"}
BANNED = ["sorry", "admit", "native_decide", "axiom", "unsafe", "implemented_by", "extern", "ofReduceBool", "debug.skipKernelTC"]


def strip_comments(s):
    s = re.sub(r"/-.*?-/", " ", s, flags=re.S)
    return re.sub(r"--.*", " ", s)


def audit():
    problems = []
    files = [p for p in LEAN.rglob("*.lean") if ".lake" not in p.parts]
    for p in files:
        code = strip_comments(p.read_text(encoding="utf-8")).replace("#print axioms", "")
        problems += [f"{p.relative_to(LEAN)} uses {w}" for w in BANNED if re.search(rf"(?<![\w.]){re.escape(w)}(?!\w)", code)]
    names = re.findall(r"#print axioms (\S+)", (LEAN / "Audit.lean").read_text(encoding="utf-8"))
    code, out = run(["lake", "env", "lean", "Audit.lean"], cwd=LEAN)
    axioms = {}
    for n in names:
        m = re.search(rf"'PaisaProof\.{n}' (?:depends on axioms: \[(.*?)\]|does not depend on any axioms)", out, re.S)
        if not m:
            problems.append(f"no axiom report for {n}")
            continue
        axioms[n] = sorted(a.strip() for a in (m.group(1) or "").split(",") if a.strip())
        problems += [f"{n} rests on {a}" for a in axioms[n] if a not in ALLOWED]
    if code:
        problems.append("Audit.lean failed: " + out[:300])
    # leanchecker replays the compiled proofs through Lean's kernel, apart from the elaborator that produced them.
    code, out = run(["lake", "env", "leanchecker", "PaisaProof.Model", "PaisaProof.Lemmas", "PaisaProof.Theorems"], cwd=LEAN)
    if code:
        problems.append("leanchecker rejected the proofs: " + out[:300])
    result = {"files": len(files), "theorems": len(axioms), "axioms": axioms, "kernelReplay": code == 0, "problems": problems}
    save("audit.json", result)
    return result


if __name__ == "__main__":
    r = audit()
    print(r)
    sys.exit(bool(r["problems"]))
