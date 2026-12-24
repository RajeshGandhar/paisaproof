// Drives the unmodified @medusajs/promotion discount loop and the @medusajs/utils totals functions.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { decorateCartTotals, MathBN } = require('@medusajs/utils');
const root = new URL('./node_modules/@medusajs/', import.meta.url);
const { getComputedActionsForItems } = require('./node_modules/@medusajs/promotion/dist/utils/compute-actions/line-items.js');
export const version = JSON.parse(readFileSync(new URL('promotion/package.json', root))).version;

// Unit conversion only: Medusa amounts are in major units, kept as decimals.
const major = n => MathBN.div(n, 100);
const minor = n => MathBN.mult(n, 100).toNumber();

export async function price(input) {
  const inclusive = input.taxInclusive;
  const items = input.lines.map((l, i) => ({
    id: String(i), quantity: l.qty, unit_price: major(l.unitPrice), is_tax_inclusive: inclusive,
    tax_lines: [{ rate: l.taxBp / 100 }], adjustments: [],
  }));
  const cart = () => ({ currency_code: 'usd', items: items.map(i => ({ ...i })), shipping_methods: [
    { id: 's', amount: major(input.shipping), is_tax_inclusive: inclusive, tax_lines: [], adjustments: [] }] });
  if (input.discounts.length) {
    const before = decorateCartTotals(cart()).items;
    const applied = new Map();                       // shared by all promotions, as in Medusa's promotion service
    input.discounts.forEach((d, n) => {
      const promotion = { code: 'p' + n, is_tax_inclusive: inclusive, application_method: {
        target_type: 'items', allocation: 'across', type: d.kind === 'percent' ? 'percentage' : 'fixed',
        value: d.kind === 'percent' ? d.bp / 100 : major(d.amount) } };
      for (const a of getComputedActionsForItems(promotion, before, applied))
        items[Number(a.item_id)].adjustments.push({ amount: a.amount, code: a.code, is_tax_inclusive: a.is_tax_inclusive });
    });
  }
  const priced = decorateCartTotals(cart());
  const sum = k => priced.items.reduce((a, i) => a + minor(i[k]), 0);
  const asked = new Map();   // the answer depends only on line and quantity, so ask Medusa once for each pair
  return {
    total: minor(priced.total),
    lines: priced.items.map(i => minor(i.total)),
    // `original_*` is before discounts. With tax inside the prices, the discount is counted with its tax too.
    discount: inclusive ? sum('original_total') - sum('total') : sum('original_subtotal') - (sum('subtotal') - sum('discount_subtotal')),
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
