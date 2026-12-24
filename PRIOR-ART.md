# Prior art

Checked on 2026-12-24 against live pages. "Not found" means not found in the files or searches named here. It is not a claim that nothing exists.

## Closest work

### Dividing0/commerce-theory (Lean 4 + Mathlib) and its Rust mirror
<https://github.com/Dividing0/commerce-theory>, <https://github.com/RustedBytes/commerce-theory>

**This already does part of the main idea**, so PaisaProof does not claim to be the first Lean model of commerce.

- What it does well: very broad (catalogue, inventory, orders, tax, accounting, CRM). It proves that an order total is bounded by gross + shipping + tax, that `refunded <= captured` is preserved by each refund, and that a floor-rounded tax line loses less than one minor unit.
- What we did not find in its Pricing, Orders, Tax, PostPurchase and FulfillmentFinance modules:
  - Coupon amount and tax enter `orderTotal` as given numbers. We found no spreading of an order discount over lines with rounding.
  - A refund is an amount checked against a balance. We found no refund by line quantity, so no "refund every unit in any order and get exactly the amount paid".
  - The Rust crate is a separate implementation that mirrors the Lean model, not code compiled from it.
  - We found no comparison with a real shop system.

### chrisflav/resources (Lean 4)
<https://github.com/chrisflav/resources>

- A double-entry ledger for shared money: verified core, encrypted sync, thin browser client. `totalNet_state` and related theorems show that balances net to zero over any event log.
- What we learn from it: keep the proved core small, and publish conformance vectors. Its browser client keeps a TypeScript `apply.ts` checked by such vectors. Our brief forbids a second copy of the maths, so our TypeScript only calls the compiled engine.
- It has no checkout pricing. GitHub reported no licence for the repository, so no code is copied from it.

### A benchmark for vericoding (arXiv 2509.22908)
<https://arxiv.org/abs/2509.22908>

- 12,504 formal specifications in Dafny, Verus and Lean. The abstract reports success rates of 27% in Lean, 44% in Verus/Rust and 82% in Dafny with off-the-shelf models.
- It measures whether a model can meet a *given* specification. Here the hard part is choosing the specification.

### FCP: Formal Context Protocol (arXiv 2611.21679, November 2026)
<https://arxiv.org/abs/2611.21679>

- Separates conformance (does the artefact meet the formal reading?) from fidelity (does the reading mean what the prose means?). A search summary says one case study is a checkout function with stacking, a cap and rounding; we have read only the abstract.
- What we take from it: SPEC-MAP.md must let a reader challenge the reading of each theorem, and every theorem needs a mutant that breaks it.

## Real rounding problems in shops

| Source | State on 2026-12-24 | What it shows |
|---|---|---|
| [WooCommerce issue 34529](https://github.com/woocommerce/woocommerce/issues/34529) | closed | Net price 19.6950407 at 23% tax, quantity 7: reporter gets 169.58, expects 7 x 24.23 = 169.61. A choice between unit and line rounding. |
| [WooCommerce PR 70298](https://github.com/woocommerce/woocommerce/pull/70298) | open | A USD order charged 9.75 on a JPY store is refunded as 10 on trunk, according to the PR. |
| [WooCommerce PR 70384](https://github.com/woocommerce/woocommerce/pull/70384) | open | The admin refund form can suggest more than was paid, because each refund is rounded on its own. The fix computes from what remains. |
| [Medusa on cart totals](https://medusajs.com/blog/cart-totals) | published 2025-08-13 | Medusa keeps full precision inside and rounds only when totals leave the system. Sub-cent values there are a **documented rule**, not a bug. |

PR 70384 is the strongest support for our refund rule: compute the refund for units `r+1..r+q` as a difference of cumulative amounts, never as `q x rounded unit price`.

## The gap this project fills

1. Proofs about the **rounding and allocation** steps, not only about totals built from amounts that are already rounded.
2. A refund theorem over **quantities in any order**, ending at exactly the amount paid.
3. The engine that runs is **compiled from the proved Lean definitions**.
4. A **differential fuzzer** against pinned, unmodified shop packages, with every difference shrunk and triaged. One standard search for differential fuzzing of shop price code returned no such study.
