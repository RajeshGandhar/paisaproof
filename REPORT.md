# Report

## What was built

- A Lean 4 order model: lines, stacked percentage and fixed discounts with caps and priorities, tax inside or on top of prices, shipping, split payment, repeated partial refunds. All of it is in [Model.lean](lean/PaisaProof/Model.lean).
- Ten theorems for the five promises in SPEC.md. [SPEC-MAP.md](SPEC-MAP.md) gives each in plain English.
- An executable compiled from those definitions, and a TypeScript package that calls it and holds no price arithmetic.
- A fuzzer that prices the same orders with Medusa, Vendure and EverShop, shrinks differences and counts them by class.
- A local web page where each amount shows its rule and theorem.
- `verify.py`, which runs every acceptance check.

## What was measured

The numbers are in [README.md](README.md) and [results/](results/). In short:

- Proofs: all compile. They rest only on `propext`, `Classical.choice` and `Quot.sound`, Lean's standard axioms.
- Broken engines: all caught, each by a failed proof and by a counterexample order.
- Package against executable: no difference on 1,000,000 orders.
- Shops: no difference left unexplained. Most are design choices, listed in [TRIAGE.md](findings/TRIAGE.md).
- Two bugs claimed: [Vendure](findings/vendure-fixed-coupon.md) and [EverShop](findings/evershop-half-cent.md).

## What failed or went wrong on the way

- The Medusa adapter first did part of the price arithmetic itself. It now calls Medusa's own promotion code, and all results were made again.
- The first shrinker took tiny steps and needed about a minute for one order with a high price. It now cuts values by halves.
- The Lean toolchain download was very slow and was fetched in parallel parts, then checked against the published SHA-256.
- **Telemetry.** Vendure's server sends anonymous usage data (such as versions and platform) a few seconds after start. The first few runs of the Vendure reproduction, on 2026-12-24, were made before this was noticed, so such events were probably sent to Vendure. No order data or names are part of them, according to Vendure's code. The script now switches it off.

## What was left out or is weaker than it could be

- The EverShop bug was not reproduced on a running shop, only on its Cart code from the unmodified package. A running shop needs PostgreSQL.
- Vendure's per-unit refund amounts often differ from the line price. They serve a route Vendure marks as replaced, and no complete refund was run, so this is not claimed as a bug.
- WooCommerce was not tested. It needs PHP and a database.
- Neither bug report was sent. That is left to the owner.
- The random orders do not follow real sales. Counts must not be read as "x% of real orders".
- The CI file was written from the current documentation of its actions and had never run while the project was being built, because nothing was pushed. It first ran on GitHub on 25 December 2026 and passed. How its runs end now is on the repository's Actions page.
- No model evaluation exists: SPEC.md asks for none, and no API key was set. Model results: not run.
- The published numbers are from one Windows machine. The checks were also run at reduced size from a fresh clone; installing the shops there was by far the slowest step, because the machine was busy with other work. A reviewing session then repeated the full `python verify.py` on Linux, from a fresh clone: every check passed, and every file in `results/` came out byte for byte as it is published here. It also read the ten theorem statements for hidden conditions. Eight hold for every order with no condition at all. The two full-refund theorems ask that the requests cover every unit and the shipping, which is what they are about.
