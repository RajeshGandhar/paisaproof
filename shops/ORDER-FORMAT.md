# Common order format for shop adapters

Amounts are integers in minor units (paise, cents). Rates are integers in basis points.

```
{ taxInclusive: boolean,
  lines:     [{ unitPrice, qty, taxBp }],
  discounts: [{ kind: "percent", bp } | { kind: "fixed", amount }],   // order-level, applied in list order
  shipping:  amount }                                                 // no tax, no discount
```

`price(order)` returns `{ total, lines: [amount incl. tax], refundUnits(lineIndex, qty, alreadyRefunded) }`.
Amounts are what the shop itself returns, in minor units, and may be fractional where the shop keeps
fractions. Adapters translate field names and units. They must not round or do price arithmetic of their own (one known exception: DECISIONS.md, item 11).
