# What is proved, in plain English

Each promise from SPEC.md, the theorem that states it, and a one-line meaning. All theorems are in
[Theorems.lean](lean/PaisaProof/Theorems.lean) and are about the definitions in [Model.lean](lean/PaisaProof/Model.lean),
the file the executable is compiled from. `tools/specmap.py` checks that every link lands on its theorem.

## T1. Line shares always add up to the order total
- [`line_shares_add_up`](lean/PaisaProof/Theorems.lean#L14): add the line totals and shipping, and you get the order total to the last paisa.
- [`discount_shares_add_up`](lean/PaisaProof/Theorems.lean#L40): split an order discount over the lines, and the parts add up to the discount.
- [`payments_add_up`](lean/PaisaProof/Theorems.lean#L53): the parts of a split payment add up to the order total.

## T2. Total refunds never exceed the amount paid
- [`refunds_never_exceed_paid`](lean/PaisaProof/Theorems.lean#L138): for any list of refund requests, valid or not, the money sent back is at most the money paid.
- [`tenders_conserved`](lean/PaisaProof/Theorems.lean#L279): what the payment methods still hold, plus what went back, is always what was paid.

## T3. Refunding everything, in any order of parts, returns exactly the amount paid
- [`full_refund_returns_paid`](lean/PaisaProof/Theorems.lean#L218): if the requests cover every unit and shipping, in parts of any size, the customer gets back exactly what they paid.
- [`full_refund_any_order`](lean/PaisaProof/Theorems.lean#L235): shuffling those parts does not change that.

## T4. No discount combination makes a total negative
- [`total_never_negative`](lean/PaisaProof/Theorems.lean#L60): in arithmetic that allows negative numbers, subtotal minus discount is still zero or more, and the total is built from it.
- [`line_discount_le`](lean/PaisaProof/Theorems.lean#L71): no single line gets a discount above its own price.

## T5. The order in which equal-priority discounts are listed does not change the total
- [`discount_order_irrelevant`](lean/PaisaProof/Theorems.lean#L91): list the same discounts in any order and the whole quote is the same.

## What is not proved
- That the tax rate, the rounding direction (halves up) or the stacking rule is the one your law or contract wants. These are definitions, chosen by people.
- The line protocol ([Wire.lean](lean/PaisaProof/Wire.lean)), the TypeScript package and the Lean compiler. They are tested, not proved.
- That a refund request reaches the bank once. The model starts after a request has been accepted.
