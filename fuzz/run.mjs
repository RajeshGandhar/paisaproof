// The differential run: node fuzz/run.mjs [orders per shop]. Independent seeded shards run at the same time.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
const perShop = Number(process.argv[2] ?? 100000);
const shards = { medusa: 5, evershop: 2, vendure: 1 };          // per tax mode, slowest shop first
const jobs = Object.entries(shards).flatMap(([shop, n]) => ['excl', 'incl'].flatMap(mode =>
  Array.from({ length: n }, (_, i) => [shop, mode, String(Math.ceil(perShop / 2 / n)), String(101 + i)])));
const run = args => new Promise((ok, bad) => {
  const c = spawn(process.execPath, ['fuzz/shard.mjs', ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
  let s = ''; c.stdout.on('data', d => { s += d; });
  c.on('close', code => code ? bad(new Error(`shard ${args.join(' ')} exited ${code}`)) : ok(JSON.parse(s.trim().split('\n').pop())));
});
const start = Date.now(), results = [], queue = [...jobs];
await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => { while (queue.length) results.push(await run(queue.shift())); }));
const order = r => jobs.findIndex(j => j[0] === r.shop && j[1] === r.mode && j[3] === String(r.seed));
results.sort((a, b) => order(a) - order(b));
const shops = {};
for (const r of results) {
  const s = shops[r.shop] ??= { version: r.version, orders: 0, classes: {}, flags: {}, maxDiff: 0, examples: {} };
  s.orders += r.orders; s.maxDiff = Math.max(s.maxDiff, r.maxDiff);
  for (const g of ['classes', 'flags']) for (const [k, v] of Object.entries(r[g])) s[g][k] = (s[g][k] ?? 0) + v;
  for (const [k, e] of Object.entries(r.examples)) {
    const key = `${k} (${r.mode})`;
    if (!s.examples[key] || JSON.stringify(e.order).length < JSON.stringify(s.examples[key].order).length) s.examples[key] = e;
  }
}
const dir = process.env.PAISAPROOF_RESULTS ?? 'results';
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/fuzz.json`, JSON.stringify(shops, null, 1) + '\n');
for (const [k, s] of Object.entries(shops)) console.log(k, s.version, s.orders, JSON.stringify(s.classes), JSON.stringify(s.flags), 'max', s.maxDiff);
console.error(`${((Date.now() - start) / 1000).toFixed(0)} s`);
