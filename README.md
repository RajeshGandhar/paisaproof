# PaisaProof

Discounts, split payments, partial refunds and rounding are where online shops quietly lose or create money, and tests only check examples.
PaisaProof is a checkout engine whose money rules are proved for every possible order in Lean 4, and it is used here to look for rounding errors in three open source shops.

## Main result

<!-- headline -->
**2,074 of 100,000 random orders in Vendure 3.9.0 got less discount than they asked for.** For example, a coupon of 200.00 on an order of 200.00 (two products, 0% and 28% tax) takes off only 187.72, and the shop asks for 12.28. This was reproduced on a complete, unmodified Vendure server.

![Order totals of three shops against the proved engine](docs/differences.svg)

The orders are synthetic, so these counts say how often the rule breaks in this generator, not in real shops.
<!-- /headline -->

A second, smaller bug is in EverShop: [an exact half cent of tax is rounded down](findings/evershop-half-cent.md). The other
differences fit a rule the shop chose, or are small enough for rounding at another step. [TRIAGE.md](findings/TRIAGE.md) explains each class.

## In plain words

**What it does.** PaisaProof works out what an order costs after discounts, tax and shipping, and what each refund should be. Its money rules are proved mathematically, so they hold for every order the engine can describe and not only for the ones somebody thought of testing.

**Who it is for**

- Developers who build checkouts, carts, coupons or refunds.
- Teams running an open source shop who want to know where rounding goes wrong.
- Anyone who wants a small, readable example of Lean 4 used on an everyday business problem.

**Why it is useful.** One lost paisa per order is hard to notice and hard to explain to an accountant. With a proved engine as the reference, a wrong total in another shop shows up as a difference you can look at.

**How it works**

1. Money is counted in whole paise or cents, never in decimals.
2. Discounts and refunds are split between the items by one rounding rule, chosen so that the parts always add up to the whole.
3. That rule and the money rules are written in Lean 4, which checks the proofs.
4. The program compiled from the same Lean file does the pricing. The TypeScript package and the web page call it, so there is no second copy of the maths.
5. Random orders are priced by real shop software and by the engine, and every difference is sorted into a known kind or reported as a bug.

**How to use it**

1. **Look:** start the page below, build an order and click a row to read the rule behind it.
2. **Use it in code:** call the TypeScript package as shown in the quick start.
3. **Read the bugs it found:** [findings/](findings/TRIAGE.md) explains each kind of difference.

## Quick start

You need [Node](https://nodejs.org) 22.18 or newer and [elan](https://lean-lang.org/install/), the Lean version manager. The first `lake build` also downloads the pinned Lean version. That is a large file: with Lean already present, all steps fit in five minutes, but on a slow line the download alone can take longer.

```
cd lean
lake build
cd ..
node web/server.ts
```

Open <http://localhost:4173>. Build an order, choose a row, and read the rule and the theorem behind it. No npm packages are needed for this.

From TypeScript:

```ts
import { Engine } from '@paisaproof/engine';

const engine = new Engine();
const q = await engine.quote(
  { taxInclusive: false, shipping: 500, shippingTaxBp: 0,
    lines: [{ unitPrice: 1999, qty: 3, taxBp: 1800 }],
    discounts: [{ kind: 'percent', value: 1000, priority: 0 }] },
  [{ item: 0, qty: 1 }]);          // refund one unit
engine.close();
```

## What is proved

For every order, with no `sorry` and no added axioms:

1. Line totals plus shipping are exactly the order total.
2. Refunds never exceed the amount paid.
3. Refunding everything, in parts of any size and order, returns exactly the amount paid.
4. No combination of discounts makes a total negative.
5. The order in which equal-priority discounts are listed changes nothing.

[SPEC-MAP.md](SPEC-MAP.md) links each sentence to its theorem.

## How it was checked

`python verify.py` runs every acceptance check from a clean build. It needs Python 3.10 or newer and installs the three shops from their lock files.

<!-- checks -->
| What | Measured | Where |
|---|---|---|
| Theorems proved, with only Lean's standard axioms | 10 | [audit.json](results/audit.json) |
| Broken engines caught, by a failed proof and by a counterexample order | 7 of 7 | [mutants.json](results/mutants.json) |
| Random orders on which the TypeScript package and the Lean executable differ | 0 of 1,000,000 | [agree.json](results/agree.json) |
| Orders compared with three shops | 300,000 | [fuzz.json](results/fuzz.json) |
| Differences that neither rounding nor a known rule can explain | 0 | [fuzz.json](results/fuzz.json) |
| Bugs claimed, each reproduced | 2 of 2 | [findings.json](results/findings.json) |
<!-- /checks -->

This project was built with Claude Code. The proofs are checked by Lean's kernel, and replayed with `leanchecker`. The numbers above are written from `results/` by
`tools/report.py`. The two bug reports were reproduced by script. No person has reviewed the code yet, and no report has been sent to the shops.
A second Claude Code session reviewed it on 2026-12-25 and repeated the full run on Linux; [REPORT.md](REPORT.md) says what it found.

## Limits

- The proofs cover the definitions in [Model.lean](lean/PaisaProof/Model.lean). The Lean compiler, the line protocol and the TypeScript package are tested, not proved.
- Tax rates are plain parameters. Nothing here says which rate or rounding rule the law asks for.
- One currency with whole minor units, discounts on the whole order only, no exchange, no shipping discounts.
- Vendure and EverShop are driven through their pricing code with database reads replaced. The Vendure bug was also reproduced on a complete server; the EverShop bug was not, because it needs PostgreSQL.
- Fuzz orders have at most four lines and two discounts (one in EverShop), and untaxed shipping. The orders are not modelled on real sales.

## Related work

- [Dividing0/commerce-theory](https://github.com/Dividing0/commerce-theory): a much broader Lean model of commerce. It takes discount and tax amounts as given, where this project proves the rounding and spreading.
- [chrisflav/resources](https://github.com/chrisflav/resources): a shared-money ledger with a verified Lean core.
- [Vericoding benchmark](https://arxiv.org/abs/2509.22908): how often models can meet a given formal specification.
- WooCommerce [34529](https://github.com/woocommerce/woocommerce/issues/34529), [70298](https://github.com/woocommerce/woocommerce/pull/70298), [70384](https://github.com/woocommerce/woocommerce/pull/70384): rounding and refund problems in a real shop.

[PRIOR-ART.md](PRIOR-ART.md) has the full comparison, [DECISIONS.md](DECISIONS.md) the design choices, and [REPORT.md](REPORT.md) what was left out.

## Licence

MIT for this repository. Vendure and EverShop are GPL-3.0 and Medusa is MIT; they are installed from npm for testing and none of their code is included here.
