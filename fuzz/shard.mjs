// One shard: node fuzz/shard.mjs <shop> <excl|incl> <orders> <seed>. Prints one JSON object.
import { CLASSES, Engine, FLAGS, compare, makeOrder, rng, shrink } from './lib.mjs';
const [, , shop, mode, count, seed] = process.argv;
const inclusive = mode === 'incl';
process.env.PP_TAX_INCLUSIVE = inclusive ? '1' : '0';
const { price, version } = await import(`../shops/${shop}/adapter.mjs`);
const engine = new Engine();
const r = rng(Number(seed));
const zero = o => Object.fromEntries(Object.keys(o).map(k => [k, 0]));
const out = { shop, version, mode, seed: Number(seed), orders: 0, classes: zero(CLASSES), flags: zero(FLAGS), maxDiff: 0, examples: {} };
const seen = {};
for (let n = 0; n < Number(count);) {
  // The engine answers a group of orders in one round trip; shops that share state between calls run one by one.
  const group = Array.from({ length: Math.min(shop === 'evershop' ? 1 : 200, Number(count) - n) }, () => makeOrder(r, shop, inclusive));
  const results = await Promise.all(group.map(o => compare(engine, price, o)));
  results.forEach((x, i) => {
    out.orders++; out.classes[x.cls]++;
    for (const f of x.flags) out.flags[f]++;
    if (x.diff) out.maxDiff = Math.max(out.maxDiff, Math.abs(x.diff));
    for (const k of [x.cls, ...x.flags]) if (k !== 'agree') { const s = seen[k] ??= []; if (s.length < 5) s.push(group[i]); }
  });
  n += group.length;
}
for (const [label, orders] of Object.entries(seen)) {
  let best;
  for (const o of orders) { const m = await shrink(engine, price, o, label); if (!best || JSON.stringify(m).length < JSON.stringify(best).length) best = m; }
  const x = await compare(engine, price, best);
  out.examples[label] = { order: best, engine: { total: x.ours.total, lines: x.ours.lines.map(l => l.total) },
    shop: { total: x.shop.total, lines: x.shop.lines, refunds: x.shop.refunds, error: x.shop.error } };
}
engine.close();
process.stdout.write(JSON.stringify(out) + '\n', () => process.exit(0));   // EverShop's database pool would keep the process alive
