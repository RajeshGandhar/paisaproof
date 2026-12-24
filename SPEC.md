# PaisaProof: checkout maths with machine-checked proofs

## Problem
Discounts, split payments, partial refunds and rounding are where online shops quietly lose or create money. Tests check examples. Build an engine whose money rules are proved for every input, then use it to look for real rounding errors in popular open source shops.

## Prior work to read first
- chrisflav/resources on GitHub: a shared-money ledger with a verified core in Lean
- A benchmark for vericoding (arXiv 2509.22908)
- WooCommerce issue 34529 and pull requests 70298 and 70384: real rounding and refund problems

## Build
1. A Lean 4 model of an order: lines, quantity, percentage and fixed discounts with stacking rules, coupons with caps, inclusive and exclusive tax rates as plain parameters, shipping, split payment, partial and repeated refunds.
2. Proved theorems, with no `sorry` and no added axioms:
   - line shares always add up to the order total
   - total refunds never exceed the amount paid
   - refunding everything in any order of parts returns exactly the amount paid
   - no discount combination makes a total negative
   - the order in which equal-priority discounts are listed does not change the total
3. An executable version compiled from the Lean code, called from a TypeScript package. No hand-written second copy of the maths.
4. A differential fuzzer that runs the same orders through the verified engine and the pricing code of at least three open source shop systems, installed at pinned versions. Shrink every difference to the smallest order.
5. Triage each difference: real bug, a different but documented rule, or our model is wrong.
6. A web page where a visitor builds an order and sees each rule and the theorem that covers it.

## Hard parts
Writing the right specification matters more than the proofs. Isolating each shop's price code. Not calling a design choice a bug.

## Acceptance checks
1. `lake build` succeeds, and a script confirms there is no `sorry`, `admit`, `native_decide` or unexpected axiom.
2. Every theorem above has a plain-English line in SPEC-MAP.md that links to it.
3. For each theorem, a deliberately broken engine makes the proof or the fuzzer fail.
4. The TypeScript package and the Lean executable agree on 1,000,000 random orders.
5. The fuzzer runs at least 100,000 orders against each of three shop systems and publishes the count of differences by class.
6. Each claimed bug has a minimal order, expected and actual amounts, and a reproduction on an unmodified install.
