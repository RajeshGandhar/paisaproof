// Starts a complete, unmodified Vendure server (in-memory SQLite, Vendure's own test launcher), creates two products and a
// coupon through the Admin API, and shops through the Shop API. Nothing in Vendure is stubbed or replaced.
process.env.VENDURE_DISABLE_TELEMETRY = 'true';   // Vendure sends anonymous usage data on start unless this is set
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(new URL('../shops/vendure/package.json', import.meta.url));
const { LanguageCode, mergeConfig } = require('@vendure/core');
const { createTestEnvironment, registerInitializer, SqljsInitializer, testConfig } = require('@vendure/testing');
const gql = require('graphql-tag').default ?? require('graphql-tag');

/** order = { lines: [{ unitPrice, qty, taxBp }], coupon }, amounts in minor units, prices without tax. */
export async function checkout({ lines, coupon }, port) {
  const dir = mkdtempSync(join(tmpdir(), 'paisaproof-vendure-'));
  registerInitializer('sqljs', new SqljsInitializer(dir));
  const { server, adminClient, shopClient } = createTestEnvironment(mergeConfig(testConfig, { apiOptions: { port } }));
  try {
    const rates = [...new Set(lines.map(l => l.taxBp))];
    const csv = join(dir, 'products.csv');
    writeFileSync(csv, ['name,slug,description,assets,facets,optionGroups,optionValues,sku,price,taxCategory,stockOnHand,trackInventory,variantAssets,variantFacets',
      ...lines.map((l, i) => `Product ${i + 1},p${i + 1},,,,,,S${i + 1},${(l.unitPrice / 100).toFixed(2)},rate${l.taxBp},1000,false,,`)].join('\n') + '\n');
    await server.init({
      productsCsvPath: csv, customerCount: 1, logging: false,
      initialData: { defaultLanguage: LanguageCode.en, defaultZone: 'Zone', countries: [{ name: 'Testland', code: 'TL', zone: 'Zone' }],
        taxRates: rates.map(r => ({ name: `rate${r}`, percentage: r / 100 })), shippingMethods: [], paymentMethods: [], collections: [] },
    });
    await adminClient.asSuperAdmin();
    const { productVariants } = await adminClient.query(gql`{ productVariants { items { id sku } } }`);
    const made = await adminClient.query(gql`mutation ($input: CreatePromotionInput!) { createPromotion(input: $input) { __typename ... on Promotion { id } } }`,
      { input: { enabled: true, couponCode: 'FIXED', conditions: [], translations: [{ languageCode: 'en', name: 'fixed amount off' }],
        actions: [{ code: 'order_fixed_discount', arguments: [{ name: 'discount', value: String(coupon) }] }] } });
    if (made.createPromotion.__typename !== 'Promotion') throw new Error('the coupon was not created');
    for (const [i, l] of lines.entries()) {
      const id = productVariants.items.find(v => v.sku === `S${i + 1}`).id;
      const r = await shopClient.query(gql`mutation ($id: ID!, $n: Int!) { addItemToOrder(productVariantId: $id, quantity: $n) { __typename } }`, { id, n: l.qty });
      if (r.addItemToOrder.__typename !== 'Order') throw new Error('could not add a product: ' + r.addItemToOrder.__typename);
    }
    const order = `{ subTotal totalWithTax discounts { amount } lines { quantity taxRate unitPrice proratedLinePrice } }`;
    const before = (await shopClient.query(gql`{ activeOrder ${order} }`)).activeOrder;
    const after = (await shopClient.query(gql`mutation { applyCouponCode(couponCode: "FIXED") { ... on Order ${order} } }`)).applyCouponCode;
    return { before, after };
  } finally {
    await server.destroy().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}
// node findings/vendure-server.mjs <port> '<order as JSON>'
if (process.argv[1]?.endsWith('vendure-server.mjs')) {
  const r = await checkout(JSON.parse(process.argv[3]), Number(process.argv[2]));
  process.stdout.write(JSON.stringify(r) + '\n', () => process.exit(0));
}
