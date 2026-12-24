// Shared parts of the differential fuzzer: orders both sides can express, comparison, classification, shrinking.
import { Engine } from '../packages/engine/src/index.ts';

export function rng(seed) {                          // mulberry32
  let s = seed >>> 0;
  const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  return { int, pick: a => a[int(0, a.length - 1)] };
}

// EverShop takes one coupon per cart and whole percentages. The other two get up to two discounts.
export const maxDiscounts = { medusa: 2, vendure: 2, evershop: 1 };

export function makeOrder({ int, pick }, shop, taxInclusive) {
  const discount = () => pick([true, false]) ? { kind: 'percent', bp: 100 * int(1, 100) } : { kind: 'fixed', amount: int(1, 5000) };
  return { taxInclusive, shipping: pick([0, 500, int(1, 3000)]),
    lines: Array.from({ length: int(1, 4) }, () => ({ unitPrice: int(1, pick([99, 999, 99999])), qty: int(1, 9), taxBp: pick([0, 500, 1200, 1800, 2000, 2800]) })),
    discounts: Array.from({ length: int(0, maxDiscounts[shop]) }, discount) };
}

/** The same order for the engine. Shops apply discounts one after another, so each gets its own priority. */
export const toEngine = o => ({ taxInclusive: o.taxInclusive, shipping: o.shipping, shippingTaxBp: 0, lines: o.lines,
  discounts: o.discounts.map((d, i) => ({ kind: d.kind, value: d.kind === 'percent' ? d.bp : d.amount, priority: i })) });

/** Refund every line one unit at a time. */
export const unitRefunds = o => o.lines.flatMap((l, i) => Array.from({ length: l.qty }, () => ({ item: i, qty: 1 })));

const EPS = 1e-6;                                    // floating point noise, in minor units
const same = (a, b) => Math.abs(a - b) < EPS;
const whole = a => same(a, Math.round(a));

/** The most two correct implementations can differ by if they only round at different points:
 *  half a unit per discount and per line on each side, the tax on a moved unit of discount, and the final rounding. */
export const roundingBound = o => 2 * (0.5 * o.discounts.length + (0.5 + 0.28) * o.lines.length) + 0.5;

export const CLASSES = {
  agree: 'the totals are equal',
  fraction: 'the shop keeps a fraction of a minor unit; rounded, its total is ours',
  rounding: 'the totals differ by no more than different rounding points can explain',
  discountLost: 'the shop gave less discount than the order asks for, by more than rounding can explain',
  spread: 'the same discount, spread over lines with different tax rates in another proportion, so the tax differs',
  unexplained: 'any other difference that rounding cannot explain',
  shopError: 'the shop threw an error',
};
/** Counted on top of the class of the total. */
export const FLAGS = {
  linesOff: "the shop's own line totals and shipping do not add up to its own order total",
  refundsOff: "refunding a line unit by unit does not add up to the shop's own price for the line",
};

export async function compare(engine, price, order) {
  const [ours, shop] = await Promise.all([engine.quote(toEngine(order), unitRefunds(order)),
    price(order).catch(e => ({ error: String(e?.message ?? e).slice(0, 200) }))]);
  const flags = [];
  if (shop.error) return { cls: 'shopError', flags, ours, shop };
  const back = ours.refunds.reduce((a, r) => a + r.amount, 0);
  if (back !== ours.total - order.shipping) throw new Error('the engine broke its own refund theorem');
  if (!same(shop.lines.reduce((a, b) => a + b, 0) + order.shipping, shop.total)) flags.push('linesOff');
  if (shop.refundUnits) {
    shop.refunds = order.lines.map((l, i) => { let s = 0; for (let k = 0; k < l.qty; k++) s += shop.refundUnits(i, 1, k); return s; });
    if (shop.refunds.some((r, i) => !same(r, shop.lines[i]))) flags.push('refundsOff');
  }
  const diff = shop.total - ours.total;
  const cls = same(diff, 0) ? 'agree'
    : !whole(shop.total) && Math.round(shop.total + EPS) === ours.total ? 'fraction'
    : Math.abs(diff) <= roundingBound(order) ? 'rounding'
    : ours.discount - shop.discount > roundingBound(order) ? 'discountLost'
    : Math.abs(ours.discount - shop.discount) <= roundingBound(order) && new Set(order.lines.map(l => l.taxBp)).size > 1 ? 'spread' : 'unexplained';
  return { cls, flags, ours, shop, diff };
}

const cost = o => o.lines.length * 1e9 + o.discounts.length * 1e8 + (o.shipping ? 1e7 : 0)
  + o.lines.reduce((a, l) => a + l.qty * 1e5 + (l.taxBp ? 5e4 : 0) + l.unitPrice, 0) + o.discounts.reduce((a, d) => a + (d.amount ?? d.bp) / 10, 0);

/** Smaller values to try: near 1 first, then cuts of v/2, v/4, ... down to 1, so a price of 100,000 takes few steps. */
const cuts = v => { const out = new Set([1, 2, 3, 5, 10]); for (let d = v >> 1; d >= 1; d >>= 1) out.add(v - d); return [...out].filter(x => x >= 1 && x < v); };

export function* smaller(o) {
  const line = (i, x) => ({ ...o, lines: o.lines.map((l, j) => j === i ? { ...l, ...x } : l) });
  const disc = (i, x) => ({ ...o, discounts: o.discounts.map((d, j) => j === i ? { ...d, ...x } : d) });
  if (o.lines.length > 1) for (let i = 0; i < o.lines.length; i++) yield { ...o, lines: o.lines.filter((_, j) => j !== i) };
  for (let i = 0; i < o.discounts.length; i++) yield { ...o, discounts: o.discounts.filter((_, j) => j !== i) };
  if (o.shipping) yield { ...o, shipping: 0 };
  for (const [i, l] of o.lines.entries()) {
    if (l.taxBp) yield line(i, { taxBp: 0 });
    for (const qty of cuts(l.qty)) yield line(i, { qty });
    for (const unitPrice of cuts(l.unitPrice)) yield line(i, { unitPrice });
  }
  for (const [i, d] of o.discounts.entries()) {
    if (d.kind === 'percent') for (const p of cuts(d.bp / 100)) yield disc(i, { bp: p * 100 });
    else for (const amount of cuts(d.amount)) yield disc(i, { amount });
  }
}

/** Greedy: take any simpler order that still shows the problem, until no single step does. */
export async function shrinkBy(shows, order) {
  let best = order, moved = true;
  while (moved) {
    moved = false;
    for (const c of smaller(best)) if (cost(c) < cost(best) && await shows(c)) { best = c; moved = true; break; }
  }
  return best;
}
export const shrink = (engine, price, order, label) =>
  shrinkBy(async o => { const r = await compare(engine, price, o); return r.cls === label || r.flags.includes(label); }, order);
export { Engine };
