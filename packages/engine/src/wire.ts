// Translates orders and answers to and from the engine's line protocol (lean/PaisaProof/Wire.lean).
import type { Order, PricedLine, Quote, Receipt, RefundRequest } from './types.ts';

function whole(n: number, name: string): number {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`${name} must be a whole number of 0 or more, got ${n}`);
  return n;
}

export function encode(o: Order, requests: readonly RefundRequest[]): string {
  const a = [o.taxInclusive ? 1 : 0, whole(o.shipping, 'shipping'), whole(o.shippingTaxBp, 'shippingTaxBp'), o.lines.length];
  for (const l of o.lines) a.push(whole(l.unitPrice, 'unitPrice'), whole(l.qty, 'qty'), whole(l.taxBp, 'taxBp'));
  a.push(o.discounts.length);
  for (const d of o.discounts) {
    if (d.kind !== 'percent' && d.kind !== 'fixed') throw new RangeError(`unknown discount kind ${d.kind}`);
    if (whole(d.priority, 'priority') > 15) throw new RangeError('priority must be 15 or less');
    a.push(d.kind === 'percent' ? 0 : 1, whole(d.value, 'value'), d.cap === undefined ? 0 : whole(d.cap, 'cap') + 1, d.priority);
  }
  const tenders = o.tenders ?? [];
  a.push(tenders.length, ...tenders.map(t => whole(t, 'tender')), requests.length);
  for (const r of requests) a.push(whole(r.item, 'item'), whole(r.qty, 'qty'));
  return a.join(' ');
}

export function decode(line: string): Quote {
  if (line.startsWith('!')) throw new Error(`the engine refused the order: ${line.slice(2)}`);
  const a = line.trim().split(' ');
  let i = 0;
  const num = (): number => {
    const n = Number(a[i++]);
    if (!Number.isSafeInteger(n)) throw new RangeError('the engine answered with an amount too large for a JavaScript number');
    return n;
  };
  const list = <T>(f: () => T): T[] => Array.from({ length: num() }, f);
  const priced = (): PricedLine =>
    ({ qty: num(), gross: num(), discount: num(), discounted: num(), net: num(), tax: num(), total: num() });
  const receipt = (): Receipt | null => (num() === 0 ? null : { amount: num(), toTenders: list(num) });
  const q: Quote = {
    subtotal: num(), discount: num(), tax: num(), total: num(),
    lines: list(priced), shipping: priced(), payments: list(num), refunds: list(receipt),
  };
  if (i !== a.length) throw new Error('the engine answer has an unexpected length');
  return q;
}
