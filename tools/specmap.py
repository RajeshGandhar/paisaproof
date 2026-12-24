"""Check 2: every theorem in the audit list has a plain-English line in SPEC-MAP.md whose link lands on that theorem.
`--fix` rewrites the line numbers."""
import re, sys
from common import LEAN, ROOT


def specmap(fix=False):
    lines = (LEAN / "PaisaProof" / "Theorems.lean").read_text(encoding="utf-8").splitlines()
    at = {m.group(1): n for n, l in enumerate(lines, 1) if (m := re.match(r"theorem (\w+)", l))}
    path = ROOT / "SPEC-MAP.md"
    text = path.read_text(encoding="utf-8")
    entry = r"- \[`(\w+)`\]\(lean/PaisaProof/Theorems\.lean#L(\d+)\): (.+)"
    if fix:
        text = re.sub(entry, lambda m: m.group(0).replace(f"#L{m.group(2)}", f"#L{at[m.group(1)]}"), text)
        path.write_text(text, encoding="utf-8", newline="\n")
    found = {m[0]: (int(m[1]), m[2]) for m in re.findall(entry, text)}
    names = re.findall(r"#print axioms (\S+)", (LEAN / "Audit.lean").read_text(encoding="utf-8"))
    problems = [f"{n} has no line" for n in names if n not in found]
    problems += [f"{n} is not in the axiom audit" for n in found if n not in names]
    problems += [f"{n} links to line {found[n][0]}, theorem is at {at.get(n)}" for n in found if found[n][0] != at.get(n)]
    sections = set(re.findall(r"^## T(\d)", text, re.M))
    problems += [f"promise T{k} has no section" for k in "12345" if k not in sections]
    return {"theorems": len(names), "linked": len(found), "promises": len(sections), "problems": problems}


if __name__ == "__main__":
    r = specmap("--fix" in sys.argv)
    print(r)
    sys.exit(bool(r["problems"]))
