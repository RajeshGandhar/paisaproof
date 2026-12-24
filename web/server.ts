// Serves the page and passes orders to the Lean executable. Theorem texts are read from the Lean source, so they cannot drift.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Engine } from '../packages/engine/src/index.ts';

const file = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const lean = file('../lean/PaisaProof/Theorems.lean').replace(/\r/g, '');
const theorem = (name: string) => {
  const m = lean.match(new RegExp(`/-- ((?:(?!-/)[\\s\\S])*?) -/\\ntheorem ${name}\\b([\\s\\S]*?) :=`));
  if (!m) throw new Error(`theorem ${name} not found`);
  return { name, says: m[1]!.replace(/\*\*[^*]*\*\*\s*/, '').replace(/\n/g, ' '), statement: `theorem ${name}${m[2]}` };
};
const theorems = JSON.stringify(Object.fromEntries(['line_shares_add_up', 'discount_shares_add_up', 'payments_add_up', 'total_never_negative',
  'line_discount_le', 'discount_order_irrelevant', 'refunds_never_exceed_paid', 'full_refund_returns_paid', 'tenders_conserved'].map(n => [n, theorem(n)])));

const engine = new Engine();
const port = Number(process.env['PORT'] ?? 4173);
const server = createServer(async (req, res) => {
  const send = (status: number, type: string, body: string) => {
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }); res.end(body);
  };
  if (req.method === 'GET' && req.url === '/') return send(200, 'text/html', file('index.html'));
  if (req.method === 'GET' && req.url === '/theorems.json') return send(200, 'application/json', theorems);
  if (req.method !== 'POST' || req.url !== '/quote') return send(404, 'text/plain', 'Not found');
  let body = '';
  for await (const c of req) if ((body += c).length > 100_000) return send(413, 'text/plain', 'Order too large');
  try {
    const { order, refunds } = JSON.parse(body);
    send(200, 'application/json', JSON.stringify(await engine.quote(order, refunds)));
  } catch (e) { send(400, 'text/plain', e instanceof Error ? e.message : 'Bad order'); }
});
server.listen(port, '127.0.0.1', () => console.log(`PaisaProof is at http://localhost:${port}`));
