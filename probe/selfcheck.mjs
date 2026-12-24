// Compares a shop only with itself. No PaisaProof maths is involved.
//   L: do its line amounts plus shipping equal its own total?
//   R: do refunds of one unit at a time add up to what it says the line cost?
import { mkdirSync, writeFileSync } from 'node:fs';
const [shop, mode, count, seed] = [process.argv[2], process.argv[3], Number(process.argv[4]), Number(process.argv[5] ?? 1)];
const inclusive = mode === 'incl';
process.env.PP_TAX_INCLUSIVE = inclusive ? '1' : '0';
const { price, version } = await import(`../shops/${shop}/adapter.mjs`);
let s = seed >>> 0;                                   // mulberry32
const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[int(0, a.length - 1)];
const make = () => ({ taxInclusive: inclusive, shipping: pick([0, 500, int(1, 3000)]),
  lines: Array.from({ length: int(1, 4) }, () => ({ unitPrice: int(1, pick([99, 999, 99999])), qty: int(1, 9), taxBp: pick([0, 500, 1200, 1800, 2000, 2800]) })),
  discounts: pick([[], [{ kind: 'percent', bp: 100 * int(1, 100) }], [{ kind: 'fixed', amount: int(1, 5000) }]]) });
const EPS = 1e-6;                                     // floating point noise, in minor units
const size = o => o.lines.length * 1e6 + o.lines.reduce((a, l) => a + l.qty * 1e3 + l.unitPrice, 0) + (o.discounts.length ? 5e5 : 0) + o.shipping / 1e3;
const out = { shop, version, mode, seed, orders: 0, errors: 0, fractionalTotals: 0, lineSumDiffers: 0,
  refundableLines: 0, refundTooLow: 0, refundTooHigh: 0, maxTooHigh: 0, maxTooLow: 0, examples: {} };
const keep = (k, o, detail) => { const z = size(o); if (!out.examples[k] || z < out.examples[k].size) out.examples[k] = { size: z, order: o, ...detail }; };
const start = Date.now();
for (let n = 0; n < count; n++) {
  const o = make();
  let r;
  try { r = await price(o); } catch (e) { out.errors++; keep('error', o, { message: String(e.message).slice(0, 200) }); continue; }
  out.orders++;
  if (Math.abs(r.total - Math.round(r.total)) > EPS) out.fractionalTotals++;
  const sum = r.lines.reduce((a, b) => a + b, 0) + o.shipping;
  if (Math.abs(sum - r.total) > EPS) { out.lineSumDiffers++; keep('lineSumDiffers', o, { total: r.total, linesPlusShipping: sum }); }
  if (r.refundUnits) o.lines.forEach((l, i) => {
    let back = 0;
    for (let k = 0; k < l.qty; k++) back += r.refundUnits(i, 1, k);
    const d = back - r.lines[i];
    out.refundableLines++;
    if (d > EPS) { out.refundTooHigh++; out.maxTooHigh = Math.max(out.maxTooHigh, d); keep('refundTooHigh', o, { line: i, paid: r.lines[i], refunded: back }); }
    if (d < -EPS) { out.refundTooLow++; out.maxTooLow = Math.max(out.maxTooLow, -d); keep('refundTooLow', o, { line: i, paid: r.lines[i], refunded: back }); }
  });
}
out.seconds = (Date.now() - start) / 1000;
for (const e of Object.values(out.examples)) delete e.size;
mkdirSync('results/selfcheck', { recursive: true });
writeFileSync(`results/selfcheck/${shop}-${mode}-${seed}.json`, JSON.stringify(out, null, 1) + '\n');
const { examples, ...line } = out;
console.log(JSON.stringify(line)); for (const [k, e] of Object.entries(examples)) console.log('  ', k, JSON.stringify(e));
process.exit(0);   // EverShop's database pool would keep the process alive
