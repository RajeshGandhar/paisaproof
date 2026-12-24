// Drives the unmodified @vendure/core OrderCalculator. Only services that would read the database are stubbed.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('@vendure/core');   // load the main entry first: the entity files import each other in a circle
const dist = '@vendure/core/dist/';
const { OrderCalculator } = require(dist + 'service/helpers/order-calculator/order-calculator.js');
const { Order } = require(dist + 'entity/order/order.entity.js');
const { OrderLine } = require(dist + 'entity/order-line/order-line.entity.js');
const { ShippingLine } = require(dist + 'entity/shipping-line/shipping-line.entity.js');
const { Promotion } = require(dist + 'entity/promotion/promotion.entity.js');
const { defaultConfig } = require(dist + 'config/default-config.js');
const { orderPercentageDiscount } = require(dist + 'config/promotion/actions/order-percentage-discount-action.js');
const { orderFixedDiscount } = require(dist + 'config/promotion/actions/order-fixed-discount-action.js');

export const version = require('@vendure/core/package.json').version;

const zone = { id: 1 };
const config = {
  taxOptions: { ...defaultConfig.taxOptions, taxZoneStrategy: { determineTaxZone: () => zone } },
  orderOptions: defaultConfig.orderOptions,
};
// The tax category id carries the rate in basis points, so the rate lookup needs no table.
const taxRates = {
  getApplicableTaxRate: async (_ctx, _zone, bp) => {
    const value = Number(bp) / 100;
    return { value, name: 'tax', apply: () => ({ description: 'tax', taxRate: value }) };
  },
};
const calculator = new OrderCalculator(
  config, { getAllWithMembers: async () => [zone] }, taxRates, {}, {}, { get: (_c, _k, f) => f() });

const promotion = (d, i) => new Promotion({
  id: i + 1, name: 'd' + i, conditions: [], promotionConditions: [],
  promotionActions: [orderPercentageDiscount, orderFixedDiscount],
  actions: [d.kind === 'percent'
    ? { code: orderPercentageDiscount.code, args: [{ name: 'discount', value: String(d.bp / 100) }] }
    : { code: orderFixedDiscount.code, args: [{ name: 'discount', value: String(d.amount) }] }],
});

export async function price(input) {
  const ctx = { channel: { id: 1, pricesIncludeTax: input.taxInclusive }, channelId: 1 };
  const lines = input.lines.map((l, i) => new OrderLine({
    id: i + 1, quantity: l.qty, orderPlacedQuantity: 0, listPrice: l.unitPrice,
    listPriceIncludesTax: input.taxInclusive, taxCategoryId: l.taxBp, adjustments: [], taxLines: [],
  }));
  const order = new Order({
    id: 1, lines, couponCodes: [], surcharges: [], modifications: [], promotions: [],
    shippingLines: [new ShippingLine({
      listPrice: input.shipping, listPriceIncludesTax: input.taxInclusive, adjustments: [],
      taxLines: [{ description: 'none', taxRate: 0 }],
    })],
  });
  await calculator.applyPriceAdjustments(ctx, order, input.discounts.map(promotion), lines,
    { recalculateShipping: false, recalculateTax: true });
  const sum = f => lines.reduce((a, l) => a + f(l), 0);
  // What placing the order records: the basis for order-level discount shares.
  for (const line of lines) line.orderPlacedQuantity = line.quantity;
  return {
    total: order.totalWithTax,
    lines: lines.map(l => l.proratedLinePriceWithTax),
    // What the lines really had taken off, in the tax basis of the prices.
    discount: input.taxInclusive ? sum(l => l.linePriceWithTax - l.proratedLinePriceWithTax) : sum(l => l.linePrice - l.proratedLinePrice),
    refundUnits: (i, qty, already) => lines[i].getRefundAmountForUnits(qty, already),
  };
}
