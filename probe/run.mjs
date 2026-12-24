// Runs the self-check on 100,000 orders per shop: independent seeded shards at the same time, then merges them.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
const PER_MODE = 50000, shards = { medusa: 5, vendure: 1, evershop: 1 };
const run = args => new Promise((ok, bad) => spawn(process.execPath, args, { stdio: ['ignore', 'ignore', 'inherit'] })
  .on('exit', c => c ? bad(new Error(`${args.join(' ')} exited ${c}`)) : ok()));
rmSync('results/selfcheck', { recursive: true, force: true });
const jobs = [];
for (const [shop, n] of Object.entries(shards)) for (const mode of ['excl', 'incl']) for (let i = 0; i < n; i++)
  jobs.push(['probe/selfcheck.mjs', shop, mode, String(PER_MODE / n), String(11 + i)]);
const start = Date.now();
await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => { while (jobs.length) await run(jobs.shift()); }));
console.log(`shards done in ${((Date.now() - start) / 1000).toFixed(0)} s`);
await import('./merge.mjs');
