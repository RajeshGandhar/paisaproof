# Plan

## Architecture

```
lean/PaisaProof/   Money, Discount, Allocate, Tax, Order, Refund   (definitions + theorems)
lean/Main.lean     JSON-lines executable compiled from those definitions
packages/engine/   TypeScript package: encodes orders, talks to the executable. No price maths.
shops/<name>/      one pinned install + one adapter per shop
fuzz/              generator, runner, shrinker, triage
web/               local page; its small server calls the same executable
mutants/           deliberately broken engines, one or more per theorem
verify.py          runs every acceptance check
```

## The model

- Money is a natural number of minor units. Rates are plain parameters in basis points.
- **Discounts** are percentage or fixed, with an optional cap and a priority. All discounts of one priority are computed on the same base and added; the sum is limited to that base; the next priority starts from what is left.
- **Allocation** of an order discount `D` over line amounts with sum `S` uses cumulative floors: `share_i = floor(D*P_i/S) - floor(D*P_(i-1)/S)`, where `P_i` is the running sum. The shares telescope to `D`, and no share exceeds its line.
- **Tax** is per line, half-up, exclusive or inclusive. Shipping is one more taxable part.
- **Payments**: tenders must add up to the total. A refund is spread over tenders by the same cumulative rule.
- **Refunds** by quantity: units `r+1..r+q` of a line worth `T` with `n` units give `floor(T*(r+q)/n) - floor(T*r/n)`.

## Theorems to prove

| Brief | Statement in words |
|---|---|
| T1 | Line shares plus shipping add up to the order total, and tenders add up to it too |
| T2 | For every accepted list of refunds, the refunded sum is at most the amount paid |
| T3 | If the refunds cover every unit and shipping, in any order and any split, the sum equals the amount paid |
| T4 | Discounts never exceed what they apply to, so nothing is hidden by subtraction stopping at zero |
| T5 | Permuting discounts that share a priority leaves the total unchanged |

T4 needs care. On natural numbers "total >= 0" is true for free, so the theorem must say `discount <= base`.

## Risks

| Risk | Answer |
|---|---|
| A theorem is true but empty (see T4) | Mutants: each theorem has a broken engine that must fail |
| A shop's price code needs its whole application | Call exported functions of the unmodified package; use an in-memory database only if needed |
| A design choice gets called a bug | Triage has three classes, and "bug" needs evidence from the shop's own documentation or its own invariants |
| Check 4 proves little, since the package calls the executable | Compare the package's long-lived pipe path with a separate direct batch run over the same orders |
| Slow runs | Independent shards run at the same time, with fixed seeds and fixed counts |

## Order of work

1. Prior art, plan, decisions.
2. Install the pinned shops and find their price code.
3. Lean model, then proofs, then the axiom audit.
4. Executable and TypeScript package.
5. Adapters, fuzzer, shrinker, triage.
6. Mutants, web page, verify.py, documents, CI.

## Toolchain found on this machine (2026-12-24)

Node 26.15.1 and Git are present. **Lean and Python are not installed.** The kit's README asks the owner to install both first, so steps 3 onwards wait for that.
