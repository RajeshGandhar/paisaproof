// Drives EverShop's own cart fields and coupon calculators through its registry. Only database lookups
// (product row, coupon row, tax percentage, shipping cost) are replaced by values from the order.
// EverShop reads its tax mode from process-wide config, so one process handles one mode: PP_TAX_INCLUSIVE=1|0.
import { readFileSync } from 'node:fs';
const inclusive = process.env.PP_TAX_INCLUSIVE === '1';
// The defaults set by EverShop's own tax bootstrap, except price_including_tax, which is the mode under test.
process.env.NODE_CONFIG = JSON.stringify({ pricing: { rounding: 'round', precision: 2,
  tax: { rounding: 'round', precision: 2, round_level: 'total', price_including_tax: inclusive } } });
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';
const root = new URL('./node_modules/@evershop/evershop/', import.meta.url);
export const version = JSON.parse(readFileSync(new URL('package.json', root))).version;
const load = p => import(new URL('dist/' + p, root));
const { addProcessor, addFinalProcessor } = await load('lib/util/registry.js');
const { registerCartBaseFields } = await load('modules/checkout/services/cart/registerCartBaseFields.js');
const { registerCartItemBaseFields } = await load('modules/checkout/services/cart/registerCartItemBaseFields.js');
const { registerCartPromotionFields } = await load('modules/promotion/services/registerCartPromotionFields.js');
const { registerCartItemPromotionFields } = await load('modules/promotion/services/registerCartItemPromotionFields.js');
const { registerDefaultCalculators } = await load('modules/promotion/services/registerDefaultCalculators.js');
const { sortFields } = await load('modules/checkout/services/cart/sortFields.js');
const { Cart } = await load('modules/checkout/services/cart/Cart.js');

const products = new Map(), coupons = new Map();
const value = f => [f];
const cartKeys = new Set(['cart_id', 'currency', 'items', 'no_shipping_required', 'coupon', 'sub_total', 'sub_total_incl_tax',
  'discount_amount', 'tax_amount', 'sub_total_with_discount', 'sub_total_with_discount_incl_tax', 'shipping_fee_draft',
  'shipping_fee_tax_percent', 'shipping_tax_amount', 'shipping_fee_excl_tax', 'shipping_fee_incl_tax', 'grand_total']);
addProcessor('cartFields', registerCartBaseFields, 0);
addProcessor('cartFields', registerCartPromotionFields, 1);
addFinalProcessor('cartFields', fields => sortFields(fields).filter(f => cartKeys.has(f.key)).map(f =>
  f.key === 'shipping_fee_draft' ? { ...f, resolvers: value(async function () { return this.shippingCost; }) }
  : f.key === 'shipping_fee_tax_percent' ? { ...f, resolvers: value(async () => 0) } : f));
addProcessor('cartItemFields', registerCartItemBaseFields, 0);
addProcessor('cartItemFields', f => f.concat([{ key: 'tax_percent', dependencies: ['product_id'],
  resolvers: value(async function () { return (await this.getProduct()).tax_percent; }) }]), 1);
addProcessor('cartItemFields', registerCartItemPromotionFields, 11);
addFinalProcessor('cartItemFields', sortFields);
addProcessor('cartItemProductLoaderFunction', () => async id => products.get(id));
addProcessor('couponLoaderFunction', () => async code => coupons.get(code));
addProcessor('couponValidatorFunctions', () => []);
addProcessor('discountCalculatorFunctions', registerDefaultCalculators);

const minor = x => x * 100;
export async function price(input) {
  if (input.taxInclusive !== inclusive) throw new Error('order tax mode does not match PP_TAX_INCLUSIVE');
  if (input.discounts.length > 1) throw new Error('EverShop takes one coupon per cart');
  products.clear(); coupons.clear();
  const cart = new Cart({});
  cart.shippingCost = input.shipping / 100;
  await cart.build();
  const items = [];
  for (const [i, l] of input.lines.entries()) {
    products.set(i + 1, { product_id: i + 1, sku: 'p' + i, name: 'p' + i, status: true, price: l.unitPrice / 100,
      tax_percent: l.taxBp / 100, weight: 1, qty: 1e9 });
    items.push(await cart.createItem(i + 1, l.qty));
  }
  await cart.setData('items', items);
  for (const d of input.discounts) {
    coupons.set('C', d.kind === 'percent'
      ? { discount_type: 'percentage_discount_to_entire_order', discount_amount: String(d.bp / 100) }
      : { discount_type: 'fixed_discount_to_entire_order', discount_amount: String(d.amount / 100) });
    await cart.setData('coupon', 'C');
  }
  return {
    total: minor(cart.getData('grand_total')),
    lines: items.map(i => minor(i.getData('line_total_with_discount_incl_tax'))),
    discount: items.reduce((a, i) => a + minor(i.getData('discount_amount')), 0),
    refundUnits: null,   // an administrator types the refund amount; EverShop computes none per unit
  };
}
