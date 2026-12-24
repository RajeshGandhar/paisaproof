// Acceptance check 6. For each claimed bug: shrink to a minimal order, show expected and actual amounts, and reproduce it on
// the package exactly as npm publishes it. Writes results/findings.json.
import { exec, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Engine, shrinkBy, smaller, toEngine } from '../fuzz/lib.mjs';
process.env.PP_TAX_INCLUSIVE = '0';
const vendure = await import('../shops/vendure/adapter.mjs');
const evershop = await import('../shops/evershop/adapter.mjs');
const engine = new Engine();
const root = fileURLToPath(new URL('..', import.meta.url));

const sh = promisify(exec);

/** Downloads the published package again and compares every file with the installed copy. */
async function unmodified(shop, name) {
  const dir = join(root, 'shops', shop), entry = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8')).packages[`node_modules/${name}`];
  const tmp = mkdtempSync(join(tmpdir(), 'paisaproof-pack-'));
  try {
    await sh(`npm pack ${name}@${entry.version} --prefer-offline --ignore-scripts --silent`, { cwd: tmp });
    const file = readdirSync(tmp).find(f => f.endsWith('.tgz'));
    const integrity = 'sha512-' + createHash('sha512').update(readFileSync(join(tmp, file))).digest('base64');
    await sh(`tar -xzf ${file}`, { cwd: tmp });
    const files = readdirSync(join(tmp, 'package'), { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => join(e.parentPath, e.name));
    const changed = files.filter(f => !readFileSync(f).equals(readFileSync(join(dir, 'node_modules', name, relative(join(tmp, 'package'), f)))));
    return { files: files.length, ok: integrity === entry.integrity && changed.length === 0 };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

const server = (port, order) => new Promise((ok, bad) => {
  const c = spawn(process.execPath, [join(root, 'findings/vendure-server.mjs'), String(port), JSON.stringify(order)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let s = ''; c.stdout.on('data', d => { s += d; });
  c.on('close', code => (code ? bad(new Error(`the Vendure server run exited ${code}`)) : ok(JSON.parse(s.trim().split('\n').pop()))));
});

async function minimise(shows, start) {
  if (!await shows(start)) throw new Error('the starting order does not show the problem');
  const order = await shrinkBy(shows, start);
  let simpler = 0;
  for (const c of smaller(order)) if (await shows(c)) simpler++;
  return { order, minimal: simpler === 0 };
}
const excl = (lines, discounts) => ({ taxInclusive: false, shipping: 0, lines, discounts });
const subtotal = async o => (await engine.quote(toEngine(o))).subtotal;

// 1. Vendure: a fixed coupon worth the whole order must leave nothing to pay.
const couponShort = async o => o.discounts.length === 1 && o.discounts[0].kind === 'fixed' && o.discounts[0].amount >= await subtotal(o) && (await vendure.price(o)).total > 0;
const realistic = excl([{ unitPrice: 10000, qty: 1, taxBp: 0 }, { unitPrice: 10000, qty: 1, taxBp: 2800 }], [{ kind: 'fixed', amount: 20000 }]);
const v = await minimise(couponShort, realistic);
const forServer = o => ({ lines: o.lines, coupon: o.discounts[0].amount });
const [small, large, checkV, checkE] = await Promise.all([server(3951, forServer(v.order)), server(3952, forServer(realistic)),
  unmodified('vendure', '@vendure/core'), unmodified('evershop', '@evershop/evershop')]);
const vEngine = await engine.quote(toEngine(v.order)), vPackage = await vendure.price(v.order);

// 2. EverShop: with one product and no discount, the order total must be the exact tax rounded to the nearest cent.
const wrongTie = async o => o.lines.length === 1 && !o.discounts.length && !o.shipping && Math.abs((await evershop.price(o)).total - (await engine.quote(toEngine(o))).total) > 0.5;
// Every price from 0.01 up is tried, so this is the cheapest single product that shows it at one of these rates.
let start;
for (let unitPrice = 1; !start; unitPrice++) for (const taxBp of [500, 1200, 1800, 2000, 2800]) {
  const o = excl([{ unitPrice, qty: 1, taxBp }], []);
  if (!start && await wrongTie(o)) start = o;
}
const e = await minimise(wrongTie, start);
const eEngine = await engine.quote(toEngine(e.order)), eShop = await evershop.price(e.order), l = e.order.lines[0];

const claims = [{
  id: 'vendure-fixed-coupon-loses-value', shop: 'Vendure', version: vendure.version, report: 'findings/vendure-fixed-coupon.md',
  title: 'a fixed coupon worth the whole order leaves money to pay when tax rates differ',
  order: v.order, minimal: v.minimal, expected: vEngine.total, actual: small.after.totalWithTax,
  reproduced: vEngine.total === 0 && small.after.totalWithTax > 0 && small.after.totalWithTax === vPackage.total && large.after.totalWithTax > 0,
  how: 'complete Vendure server on an in-memory database, through its Admin and Shop APIs',
  realisticOrder: { order: realistic, subtotal: large.before.subTotal, coupon: 20000, expected: (await engine.quote(toEngine(realistic))).total, actual: large.after.totalWithTax, discountGiven: -large.after.discounts[0].amount },
  packageUnmodified: checkV.ok, filesCompared: checkV.files,
}, {
  id: 'evershop-half-cent-rounds-down', shop: 'EverShop', version: evershop.version, report: 'findings/evershop-half-cent.md',
  title: 'an exact half cent of tax is rounded down because of floating point',
  order: e.order, minimal: e.minimal, expected: eEngine.total, actual: Math.round(eShop.total),
  exactTaxTimes10000: l.unitPrice * l.qty * l.taxBp, shopLineTotal: Math.round(eShop.lines[0]),
  reproduced: (l.unitPrice * l.qty * l.taxBp) % 10000 === 5000 && eEngine.total - Math.round(eShop.total) === 1,
  how: "EverShop's own Cart class with its default rounding settings and prices entered without tax; product rows come from memory instead of PostgreSQL",
  packageUnmodified: checkE.ok, filesCompared: checkE.files,
}];
const dir = process.env.PAISAPROOF_RESULTS ?? join(root, 'results');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'findings.json'), JSON.stringify({ claims }, null, 1) + '\n');
for (const c of claims) console.log(c.reproduced && c.minimal && c.packageUnmodified ? 'reproduced' : 'NOT REPRODUCED', c.shop, c.title, JSON.stringify(c.order), 'expected', c.expected, 'actual', c.actual, 'files', c.filesCompared, c.packageUnmodified, 'minimal', c.minimal);
engine.close();
process.exit(claims.every(c => c.reproduced && c.minimal && c.packageUnmodified) ? 0 : 1);
