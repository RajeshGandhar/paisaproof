import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Engine, type Order } from '../src/index.ts';

let engine: Engine;
before(() => { engine = new Engine(); });
after(() => engine.close());

const order: Order = { taxInclusive: false, shipping: 500, shippingTaxBp: 0,
  lines: [{ unitPrice: 1999, qty: 3, taxBp: 1800 }, { unitPrice: 333, qty: 7, taxBp: 500 }],
  discounts: [{ kind: 'percent', value: 1000, priority: 0 }] };

// Worked by hand: gross 5997 + 2331 = 8328; 10% is 832.8, so 833. Shares: floor(833*5997/8328) = 599, rest 234.
// Tax: 5398 * 18% = 971.64, so 972. 2097 * 5% = 104.85, so 105.
test('prices an order worked out by hand', async () => {
  const q = await engine.quote(order);
  assert.deepEqual([q.subtotal, q.discount, q.tax, q.total], [8328, 833, 1077, 9072]);
  assert.deepEqual(q.lines.map(l => [l.discount, l.tax, l.total]), [[599, 972, 6370], [234, 105, 2202]]);
});
test('prices that include tax: the total does not change, only its split', async () => {
  const q = await engine.quote({ ...order, taxInclusive: true, discounts: [] });
  assert.equal(q.total, 8828);
  assert.equal(q.lines[0]!.net, 5082);                    // 5997 / 1.18 = 5082.2
});
test('refunds: parts add up, a second full refund is refused', async () => {
  const one = { item: 0, qty: 1 };
  const q = await engine.quote({ ...order, tenders: [4000] }, [one, one, one, one, { item: 1, qty: 7 }, { item: 2, qty: 1 }]);
  assert.deepEqual(q.refunds.map(r => r?.amount ?? null), [2123, 2123, 2124, null, 2202, 500]);
  assert.deepEqual(q.payments, [4000, 5072]);
  assert.deepEqual([0, 1].map(t => q.refunds.reduce((a, r) => a + (r?.toTenders[t] ?? 0), 0)), q.payments);
});
test('a cap limits one discount; equal priorities share one base', async () => {
  const lines = [{ unitPrice: 10000, qty: 1, taxBp: 0 }];
  const at = (a: number, b: number) => engine.quote({ ...order, shipping: 0, lines, discounts: [
    { kind: 'percent', value: 5000, cap: 1000, priority: a }, { kind: 'percent', value: 1000, priority: b }] });
  assert.equal((await at(0, 0)).discount, 2000);          // 1000 (capped) + 10% of 10000
  assert.equal((await at(0, 1)).discount, 1900);          // 1000 (capped) + 10% of 9000
});
test('bad input is refused before or by the engine', async () => {
  await assert.rejects(engine.quote({ ...order, shipping: 1.5 }), RangeError);
  await assert.rejects(engine.quote({ ...order, shipping: -1 }), RangeError);
  await assert.rejects(engine.quote({ ...order, discounts: [{ kind: 'fixed', value: 1, priority: 16 }] }), RangeError);
});
test('a stopped engine rejects instead of hanging', async () => {
  const e = new Engine(); e.close();
  await assert.rejects(e.quote(order), /closed/);
});
