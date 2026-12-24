# Triage draft: shops compared with themselves

**Status: preliminary, no bug is claimed.** This run compares each shop only with its own output. It is not
acceptance check 5, which needs the verified engine. Data: `results/selfcheck.json`, from `node probe/run.mjs`.
Every example below was also checked by hand.

## Vendure 3.9.0: refunding unit by unit does not return the line's price

- Smallest order found: one line, 2 x 0.04, 18% tax on top. The line costs `round(4 x 2 x 1.18) = 9`. One unit is
  `round(4.72) = 5`, so two single-unit refunds give 10. The opposite also happens: 2 x 0.03 at 12% costs 7 and
  returns 6.
- Where: `OrderLine.getRefundAmountForUnits` falls back to `proratedUnitPriceWithTax * quantity`.
- Provisional class: **different rule, on a deprecated route.** `RefundOrderInput.lines` is marked "Use the `amount`
  field instead" in Vendure's own API types, and a comment in `payment.service.js` says the old way will be removed.
- Limits: this calls the pricing class directly. Refunds are also held to each payment's remaining balance, so more
  than the whole payment should not leave. A full refund flow has not been run.
- Related known issue: [vendure 4811](https://github.com/vendure-ecommerce/vendure/issues/4811) (closed), on how
  order-level discounts are spread again after a cancellation. It is a different mechanism.

## EverShop 2.4.0: with prices excluding tax, line totals can differ from the order total

- Smallest order found: one line, 2 x 4.05 at 5% tax. The line shows 8.50 and the order total is 8.51.
- Tax is 40.5 minor units, exactly half. The line and the order round it along different paths, and floating point
  decides the side.
- Provisional class: **documented setting** for several lines, because `round_level` defaults to `total`. The
  one-line case is **open**: with a single line both levels should agree. To be shrunk and checked against the engine.

## Medusa 2.25.4: no internal difference, many fractional totals

- Many order totals are not whole minor units. Class: **documented rule.** Medusa says it keeps full precision and
  rounds only when totals leave the system (<https://medusajs.com/blog/cart-totals>).
