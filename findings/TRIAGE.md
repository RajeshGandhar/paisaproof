# Triage of every difference

The fuzzer puts each order in one class by the total, and adds two flags that compare the shop only with itself.
`fuzz/lib.mjs` holds the exact definitions; `results/fuzz.json` holds a shrunk example of each.

<!-- counts -->
| Class | Medusa 2.25.4 | EverShop 2.4.0 | Vendure 3.9.0 |
|---|---:|---:|---:|
| `agree` | 40,067 | 90,125 | 80,388 |
| `fraction` | 46,863 | 0 | 0 |
| `rounding` | 13,070 | 9,875 | 9,480 |
| `spread` | 0 | 0 | 8,058 |
| `discountLost` | 0 | 0 | 2,074 |
| `unexplained` | 0 | 0 | 0 |
| `shopError` | 0 | 0 | 0 |
| `linesOff` | 0 | 9,599 | 0 |
| `refundsOff` | 0 | 0 | 65,385 |
<!-- /counts -->

## Real bugs

| Class | Shop | Report |
|---|---|---|
| `discountLost` | Vendure | [A fixed coupon worth the whole order leaves money to pay](vendure-fixed-coupon.md) |
| inside `rounding` and `linesOff` | EverShop | [An exact half cent is rounded down](evershop-half-cent.md) |

Only orders with a fixed coupon worth the whole order are claimed as the Vendure bug. The same step also trims large
percentage discounts; that is the same mechanism, but no separate claim is made for it.

## Different rule, documented or a setting of the shop

| Class | Shop | Rule |
|---|---|---|
| `fraction` | Medusa | Medusa keeps full precision and rounds only when totals leave the system ([its own article](https://medusajs.com/blog/cart-totals)). |
| `rounding` | Medusa | The same rule. Its fraction, rounded once at the end, can land on another cent than our rounding per discount and per line. |
| `rounding` | Vendure | Each line is rounded from the discounted price, and discount shares go to the largest remainder. Ours uses running totals. |
| `rounding`, `linesOff` | EverShop | `pricing.tax.round_level` defaults to `total`: tax is summed over lines and rounded once, so line totals need not add up to the order total. |
| `spread` | Vendure | The default strategy weights lines by price **including** tax, and says so in its documentation. With different tax rates the taxed part changes. |
| `refundsOff` | Vendure | `getRefundAmountForUnits` uses a rounded unit price times quantity. It serves `RefundOrderInput.lines`, which Vendure marks as replaced by `amount`. No full refund flow was run, so no bug is claimed. |

## Our model was wrong

- None in the final run. During the work, the Medusa adapter kept its own running total between promotions. That was a
  mistake on our side, so it now calls `@medusajs/promotion` itself. See decision 11.

## What `rounding` does and does not mean

A difference is `rounding` if it is within a bound worked out from the number of lines and discounts. The bound shows
that rounding points *can* explain it, not that each such order was read by a person. The EverShop bug was found by
looking inside this class, at orders with one product and no discount, where there is nothing to round differently.
