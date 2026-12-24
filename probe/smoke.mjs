const order = { taxInclusive: false, shipping: 500, discounts: [{ kind: 'percent', bp: 1000 }],
  lines: [{ unitPrice: 1999, qty: 3, taxBp: 1800 }, { unitPrice: 333, qty: 7, taxBp: 500 }] };
for (const s of process.argv.slice(2)) {
  const m = await import(`../shops/${s}/adapter.mjs`);
  for (const o of [order, { ...order, taxInclusive: true }, { ...order, discounts: [] }]) {
    const r = await m.price(o);
    console.log(s, m.version, r.total, JSON.stringify(r.lines), 'refund 3 singles of line 0:', [0, 1, 2].map(k => r.refundUnits(0, 1, k)).join('+'));
  }
}
