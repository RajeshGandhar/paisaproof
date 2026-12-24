// Draws the same random orders as lean/PaisaProof/Gen.lean, in the same sequence.
import type { Discount, Line, Order, RefundRequest } from './types.ts';

export class Gen {
  #s: number;
  constructor(seed: number) { this.#s = seed >>> 0; }
  next(n: number): number {
    this.#s = (Math.imul(this.#s, 1664525) + 1013904223) >>> 0;
    return (this.#s >>> 8) % n;
  }
  pick(xs: readonly number[]): number { return xs[this.next(xs.length)]!; }
  many<T>(n: number, f: () => T): T[] { return Array.from({ length: n }, f); }

  line(): Line {
    const unitPrice = this.next(this.pick(SCALES));
    return { unitPrice, qty: this.next(13), taxBp: this.pick(RATES) };
  }
  discount(): Discount {
    const fixed = this.next(2) === 1;
    const value = this.next(fixed ? 20000 : 12001);
    const cap = this.next(3) === 0 ? { cap: this.next(3000) } : {};
    return { kind: fixed ? 'fixed' : 'percent', value, ...cap, priority: this.next(3) };
  }
  order(): { order: Required<Order>; requests: RefundRequest[] } {
    const taxInclusive = this.next(2) === 1;
    const shipping = this.next(4) === 0 ? 0 : this.next(3000);
    const shippingTaxBp = this.pick(RATES);
    const n = 1 + this.next(5);
    const lines = this.many(n, () => this.line());
    const discounts = this.many(this.next(4), () => this.discount());
    const tenders = this.many(this.next(3), () => this.next(50000));
    const requests = this.many(this.next(7), () => ({ item: this.next(n + 2), qty: this.next(6) }));
    return { order: { taxInclusive, shipping, shippingTaxBp, lines, discounts, tenders }, requests };
  }
}
const RATES = [0, 0, 500, 1200, 1800, 2000, 2800, 825];
const SCALES = [100, 1000, 100000, 10000000];
