# EverShop 2.4.0: an exact half cent is rounded down

Not sent to anyone. Sending it is up to the owner of this repository.

**Setup.** Default rounding (`round`, 2 decimals, `round_level: total`), with prices entered without tax (`price_including_tax: false`; the default is `true`).

| Minimal order | Amount |
|---|---|
| One product, 2.90, 5% tax | tax is exactly 0.145 |
| Expected total | 3.05 |
| EverShop order total | **3.04** |
| EverShop line total, same order | 3.05 |

**Why 3.05 is expected.** `round` sends halves up: the shop's own line total for this order is 3.05. With one product and no
discount, "round per line" and "round per order" must agree.

**Cause.** Amounts are floating point numbers in major units. `toPrice` computes `Math.round(price * 100) / 100`; 0.145 has no exact
binary form, and `0.145 * 100` comes out just below 14.5.

**Reproduce:** `node findings/reproduce.mjs`. It searches upwards from 0.01, so this is the cheapest single product that shows it at 5, 12, 18, 20 or 28%.

**Limits of this reproduction.** It runs EverShop's own `Cart`, field resolvers and calculators from the unmodified package, registered through its
own registry. Product rows come from memory, because EverShop needs PostgreSQL, which was not installed. The storefront was not run.

**Size.** One cent, only on exact halves. A possible fix is to compute in whole cents, or to round with a decimal library.
