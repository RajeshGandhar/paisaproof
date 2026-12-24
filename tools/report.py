"""Draws docs/differences.svg and fills the numbers in README.md and findings/TRIAGE.md from results/. `--check` only compares."""
import json, re, sys
from common import ROOT

R = {n: json.loads((ROOT / "results" / f"{n}.json").read_text(encoding="utf-8")) for n in ["fuzz", "agree", "audit", "mutants", "findings"]}
F = R["fuzz"]
NAMES = {"medusa": "Medusa", "vendure": "Vendure", "evershop": "EverShop"}
# class: (legend text, fill, text on the fill). Grey is agreement; the colours are the differences.
CLASSES = {
    "agree": ("Same total", "#d3d7dc", "#191919"),
    "fraction": ("Shop keeps fractions of a cent", "#257de0", "#ffffff"),
    "rounding": ("Rounded at another step", "#f47230", "#191919"),
    "spread": ("Discount spread by price with tax", "#00b894", "#191919"),
    "discountLost": ("Less discount than asked", "#f2a600", "#191919"),
    "unexplained": ("Unexplained", "#ec4647", "#191919"),
    "shopError": ("Shop error", "#6a4ce2", "#ffffff"),
}


def svg():
    left, width, row, top = 118, 640, 66, 104
    used = [c for c in CLASSES if any(s["classes"][c] for s in F.values())]
    out, x, y = [], 24, 62
    for c in used:
        name = CLASSES[c][0]
        w = 22 + 6.7 * len(name) + 18
        if x + w > left + width + 24:
            x, y = 24, y + 22
        out.append(f'<rect x="{x}" y="{y - 10}" width="12" height="12" rx="3" fill="{CLASSES[c][1]}"/><text x="{x + 18}" y="{y}" class="s">{name}</text>')
        x += w
    top = y + 26
    for i, (shop, s) in enumerate(F.items()):
        yy, x, small = top + i * row, left, []
        out.append(f'<text x="24" y="{yy + 13}" class="n">{NAMES[shop]}</text><text x="24" y="{yy + 29}" class="s">{s["version"]}</text>')
        for c in used:
            n = s["classes"][c]
            if not n:
                continue
            w = width * n / s["orders"]
            out.append(f'<rect x="{x:.1f}" y="{yy}" width="{max(w - 2, 1):.1f}" height="28" rx="{min(4, w / 4):.1f}" fill="{CLASSES[c][1]}"><title>{CLASSES[c][0]}: {n:,}</title></rect>')
            if w > 52:
                out.append(f'<text x="{x + 8:.1f}" y="{yy + 19}" class="v" fill="{CLASSES[c][2]}">{n:,}</text>')
            else:
                small.append(f"{CLASSES[c][0]}: {n:,}")
            x += w
        if small:
            out.append(f'<text x="{left + width - 2}" y="{yy + 44}" class="s" text-anchor="end">{"; ".join(small)}</text>')
    h = top + len(F) * row
    label = "; ".join(f"{NAMES[k]}: " + ", ".join(f"{CLASSES[c][0].lower()} {v['classes'][c]:,}" for c in used) for k, v in F.items())
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {left + width + 24} {h}" role="img" aria-label="{label}">'
            '<style>text{font-family:"Segoe UI",system-ui,sans-serif;fill:#191919}.t{font-size:17px;font-weight:600}.n{font-size:14px;font-weight:600}'
            '.s{font-size:12.5px;fill:#555}.v{font-size:12.5px;font-weight:600}</style>'
            f'<rect width="100%" height="100%" fill="#ffffff"/><text x="24" y="32" class="t">Order totals against the proved engine, {min(s["orders"] for s in F.values()):,} random orders per shop</text>'
            + "".join(re.sub(r'class="v" fill="(#\w+)"', r'class="v" style="fill:\1"', o) for o in out) + "</svg>\n")


def headline():
    v, big = F["vendure"], R["findings"]["claims"][0]["realisticOrder"]
    lost, n = v["classes"]["discountLost"], v["orders"]
    rs = lambda a: f"{a / 100:,.2f}"
    return (f"**{lost:,} of {n:,} random orders in Vendure {v['version']} got less discount than they asked for.** For example, a coupon of {rs(big['coupon'])} "
            f"on an order of {rs(big['subtotal'])} (two products, 0% and 28% tax) takes off only {rs(big['discountGiven'])}, and the shop asks for {rs(big['actual'])}. "
            f"This was reproduced on a complete, unmodified Vendure server.\n\n"
            "![Order totals of three shops against the proved engine](docs/differences.svg)\n\n"
            "The orders are synthetic, so these counts say how often the rule breaks in this generator, not in real shops.")


def checks():
    a, m, g = R["audit"], R["mutants"], R["agree"]
    return "\n".join([
        "| What | Measured | Where |", "|---|---|---|",
        f"| Theorems proved, with only Lean's standard axioms | {a['theorems']} | [audit.json](results/audit.json) |",
        f"| Broken engines caught, by a failed proof and by a counterexample order | {m['caught']} of {m['mutants']} | [mutants.json](results/mutants.json) |",
        f"| Random orders on which the TypeScript package and the Lean executable differ | {g['differ']} of {g['orders']:,} | [agree.json](results/agree.json) |",
        f"| Orders compared with three shops | {sum(s['orders'] for s in F.values()):,} | [fuzz.json](results/fuzz.json) |",
        f"| Differences that neither rounding nor a known rule can explain | {sum(s['classes']['unexplained'] for s in F.values())} | [fuzz.json](results/fuzz.json) |",
        f"| Bugs claimed, each reproduced | {sum(c['reproduced'] for c in R['findings']['claims'])} of {len(R['findings']['claims'])} | [findings.json](results/findings.json) |"])


def counts():
    cols = [c for c in CLASSES] + ["linesOff", "refundsOff"]
    get = lambda s, c: s["classes"].get(c, s["flags"].get(c))
    return "\n".join(["| Class | " + " | ".join(f"{NAMES[k]} {s['version']}" for k, s in F.items()) + " |", "|---|" + "---:|" * len(F)]
                     + [f"| `{c}` | " + " | ".join(f"{get(s, c):,}" for s in F.values()) + " |" for c in cols])


def main(check):
    want = {"docs/differences.svg": svg()}
    for path, blocks in {"README.md": {"headline": headline(), "checks": checks()}, "findings/TRIAGE.md": {"counts": counts()}}.items():
        text = (ROOT / path).read_text(encoding="utf-8")
        for name, body in blocks.items():
            text, n = re.subn(rf"(<!-- {name} -->\n).*?(<!-- /{name} -->)", lambda m: m[1] + body + "\n" + m[2], text, flags=re.S)
            assert n == 1, f"{path} needs one {name} block"
        want[path] = text
    stale = [p for p, t in want.items() if not (ROOT / p).exists() or (ROOT / p).read_text(encoding="utf-8") != t]
    if not check:
        for p in stale:
            (ROOT / p).write_text(want[p], encoding="utf-8", newline="\n")
    return stale


if __name__ == "__main__":
    s = main("--check" in sys.argv)
    print(("out of date: " if "--check" in sys.argv else "written: ") + (", ".join(s) or "none"))
    sys.exit(bool(s) and "--check" in sys.argv)
