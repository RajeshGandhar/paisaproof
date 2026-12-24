// Drives the unmodified @medusajs/utils totals and promotion functions.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { decorateCartTotals, calculateAdjustmentAmountFromPromotion, MathBN, ApplicationMethodAllocation,
  ApplicationMethodType } = require('@medusajs/utils');
export const version = JSON.parse(readFileSync(
  new URL('./node_modules/@medusajs/utils/package.json', import.meta.url))).version;

// Medusa amounts are in major units, kept as decimals.
const major = n => MathBN.div(n, 100);
const minor = n => MathBN.mult(n, 100).toNumber();

export async function price(input) {
  const items = input.lines.map((l, i) => ({
    id: String(i), quantity: l.qty, unit_price: major(l.unitPrice), is_tax_inclusive: input.taxInclusive,
    tax_lines: [{ rate: l.taxBp / 100 }], adjustments: [],
  }));
  const cart = () => ({ currency_code: 'usd', items: items.map(i => ({ ...i })),
    shipping_methods: [{ id: 's', amount: major(input.shipping), is_tax_inclusive: input.taxInclusive, tax_lines: [], adjustments: [] }] });
  const base = decorateCartTotals(cart()).items;
  const key = input.taxInclusive ? 'original_total' : 'subtotal';
  const applied = items.map(() => MathBN.convert(0));   // excl. tax, as Medusa accumulates it
  for (const d of input.discounts) {
    const left = base.map((b, i) => MathBN.sub(b[key], input.taxInclusive
      ? MathBN.mult(applied[i], MathBN.div(b.original_total, b.subtotal)) : applied[i]));
    const sum = MathBN.sum(...left);
    base.forEach((b, i) => {
      const amount = calculateAdjustmentAmountFromPromotion(
        { quantity: items[i].quantity, subtotal: b.subtotal, original_total: b.original_total },
        { value: d.kind === 'percent' ? d.bp / 100 : major(d.amount), applied_value: applied[i],
          type: d.kind === 'percent' ? ApplicationMethodType.PERCENTAGE : ApplicationMethodType.FIXED,
          allocation: ApplicationMethodAllocation.ACROSS, max_quantity: null, is_tax_inclusive: input.taxInclusive },
        sum);
      if (!MathBN.gt(amount, 0)) return;
      items[i].adjustments = [...items[i].adjustments, { amount, is_tax_inclusive: input.taxInclusive }];
      applied[i] = MathBN.add(applied[i], input.taxInclusive ? MathBN.mult(amount, MathBN.div(b.subtotal, b.original_total)) : amount);
    });
  }
  const priced = decorateCartTotals(cart());
  const asked = new Map();   // the answer depends only on line and quantity, so ask Medusa once for each pair
  return {
    total: minor(priced.total),
    lines: priced.items.map(i => minor(i.total)),
    // The amount Medusa reports for `qty` requested units: per-unit net total times quantity.
    refundUnits: (i, qty) => {
      const key = i + ':' + qty;
      if (asked.has(key)) return asked.get(key);
      const c = cart();
      c.items[i].detail = { return_requested_quantity: qty };
      asked.set(key, minor(decorateCartTotals(c).items[i].return_requested_total));
      return asked.get(key);
    },
  };
}
