// Acceptance check 4: the package and the bare executable answer the same random orders the same way.
// The executable generates, prices and describes orders by itself ("selftest"). The package generates the same orders in
// TypeScript, sends them through its own encoder, the engine's wire format and its own decoder, and describes the result.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { Gen } from '../src/gen.ts';
import { Engine, enginePath, type Order, type PricedLine, type Quote, type RefundRequest } from '../src/index.ts';

const priced = (p: PricedLine) =>
  `qty=${p.qty} gross=${p.gross} discount=${p.discount} discounted=${p.discounted} net=${p.net} tax=${p.tax} total=${p.total}`;

function describe(o: Required<Order>, rs: RefundRequest[], q: Quote): string {
  return [`inclusive=${o.taxInclusive} shipping=${o.shipping}@${o.shippingTaxBp}`,
    ...o.lines.map(l => `${l.unitPrice}x${l.qty}@${l.taxBp}`),
    ...o.discounts.map(d => `${d.kind} ${d.value}${d.cap === undefined ? ' uncapped' : ` cap ${d.cap}`} priority ${d.priority}`),
    `tenders=${o.tenders}`, rs.map(r => `${r.item}*${r.qty}`).join(' '),
    `subtotal=${q.subtotal} discount=${q.discount} tax=${q.tax} total=${q.total}`,
    ...q.lines.map(priced), `shipping ${priced(q.shipping)}`, `payments=${q.payments}`,
    q.refunds.map(r => (r ? `${r.amount}<${r.toTenders}>` : 'refused')).join(' ')].join('|');
}

async function shard(seed: number, count: number) {
  const child = spawn(enginePath(), ['selftest', String(seed), String(count)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const engine = new Engine(), gen = new Gen(seed);
  let orders = 0, differ = 0, refused = 0, first: { typescript: string; lean: string } | undefined;
  const check = async (group: string[]) => {
    const drawn = group.map(() => gen.order());
    const quotes = await Promise.all(drawn.map(d => engine.quote(d.order, d.requests)));
    group.forEach((lean, i) => {
      const { order, requests } = drawn[i]!, q = quotes[i]!, typescript = describe(order, requests, q);
      orders++; refused += q.refunds.filter(r => r === null).length;
      if (typescript !== lean) { differ++; first ??= { typescript, lean }; }
    });
  };
  let group: string[] = [];
  for await (const l of createInterface({ input: child.stdout })) if (group.push(l) === 1000) { await check(group); group = []; }
  await check(group);
  engine.close();
  return { orders, differ, refused, first };
}

if (process.argv[2] === 'shard') {
  console.log(JSON.stringify(await shard(Number(process.argv[3]), Number(process.argv[4]))));
} else {
  const total = Number(process.argv[2] ?? 1_000_000), n = 8, start = Date.now();
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => new Promise<Awaited<ReturnType<typeof shard>>>((ok, bad) => {
    const c = spawn(process.execPath, [fileURLToPath(import.meta.url), 'shard', String(i + 1), String(Math.ceil(total / n))], { stdio: ['ignore', 'pipe', 'inherit'] });
    let s = ''; c.stdout.on('data', d => { s += d; });
    c.on('close', code => (code ? bad(new Error(`shard ${i + 1} exited ${code}`)) : ok(JSON.parse(s))));
  })));
  const sum = (k: 'orders' | 'differ' | 'refused') => parts.reduce((a, p) => a + p[k], 0);
  const out = { orders: sum('orders'), differ: sum('differ'), refusedRefundRequests: sum('refused'), firstDifference: parts.find(p => p.first)?.first ?? null };
  const results = process.env['PAISAPROOF_RESULTS'] ?? fileURLToPath(new URL('../../../results', import.meta.url));
  mkdirSync(results, { recursive: true });
  writeFileSync(join(results, 'agree.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(JSON.stringify(out)); console.error(`${((Date.now() - start) / 1000).toFixed(0)} s`);
}
