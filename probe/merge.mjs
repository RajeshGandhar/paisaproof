// Adds up the self-check shards into results/selfcheck.json.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const out = {};
for (const f of readdirSync('results/selfcheck').sort()) {
  const r = JSON.parse(readFileSync('results/selfcheck/' + f));
  const k = `${r.shop}@${r.version} ${r.mode}`;
  const o = out[k] ??= { shards: 0, orders: 0, errors: 0, fractionalTotals: 0, lineSumDiffers: 0, refundableLines: 0, refundTooLow: 0, refundTooHigh: 0, maxTooLow: 0, maxTooHigh: 0, examples: {} };
  o.shards++;
  for (const x of ['orders', 'errors', 'fractionalTotals', 'lineSumDiffers', 'refundableLines', 'refundTooLow', 'refundTooHigh']) o[x] += r[x];
  for (const x of ['maxTooLow', 'maxTooHigh']) o[x] = Math.max(o[x], r[x]);
  for (const [n, e] of Object.entries(r.examples)) o.examples[n] ??= e;
}
writeFileSync('results/selfcheck.json', JSON.stringify(out, null, 1) + '\n');
for (const [k, { examples, ...v }] of Object.entries(out)) { console.log(k, JSON.stringify(v)); for (const [n, e] of Object.entries(examples)) console.log('  ', n, JSON.stringify(e)); }
