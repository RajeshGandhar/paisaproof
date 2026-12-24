# Vendure 3.9.0: a fixed coupon worth the whole order leaves money to pay

Not sent to anyone. Sending it is up to the owner of this repository.

**Setup.** Channel prices without tax (`pricesIncludeTax: false`), the built-in `order_fixed_discount` action, default configuration.

| | Minimal order | Everyday amounts |
|---|---|---|
| Products | 0.03 at 0% tax, 0.02 at 28% tax | 100.00 at 0% tax, 100.00 at 28% tax |
| Subtotal without tax | 0.05 | 200.00 |
| Coupon | 0.05 | 200.00 |
| Expected to pay | 0.00 | 0.00 |
| Vendure asks for | **0.01** | **12.28** |

**Why zero is expected.** The action itself limits the discount to `order.subTotal`, so it returns the full 200.00. After
that, no taxable amount is left.

**Cause.** In `OrderCalculator.applyOrderPromotions` the discount is an amount without tax, but the shares are weighted by
`proratedLinePriceWithTax`. The 28% line gets 112.28 of the 200.00. `OrderLine.addAdjustment` then limits the share to
the line's price, 100.00, and the other 12.28 is dropped instead of moving to the other line.

**Reproduce** (complete server, in-memory SQLite, Admin and Shop APIs, nothing stubbed):

```
node findings/vendure-server.mjs 3951 '{"lines":[{"unitPrice":10000,"qty":1,"taxBp":0},{"unitPrice":10000,"qty":1,"taxBp":2800}],"coupon":20000}'
```

In PowerShell 5.1, use `node findings/reproduce.mjs`, because that shell removes the inner quotes.

**Not affected.** Orders where all lines share one tax rate, or channels with prices including tax: the run found no lost discount there.

**A possible fix.** Weight by the price in the same tax basis as the discount, or give the trimmed amount to lines that still have room.

**Related.** [Issue 653](https://github.com/vendurehq/vendure/issues/653) (January 2021, closed) reported that shares are out of
proportion when tax rates differ. It does not mention a lost amount. Three title searches of the issue tracker on 2026-12-24 found nothing closer.
