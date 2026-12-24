/** All amounts are whole minor units (paise, cents). All rates are basis points: 1800 is 18%. */
export interface Line { unitPrice: number; qty: number; taxBp: number }
export interface Discount {
  kind: 'percent' | 'fixed';
  /** Basis points for `percent`, minor units for `fixed`. */
  value: number;
  /** The most this one discount can give. */
  cap?: number;
  /** 0 to 15. Priority 0 is applied first. Discounts of equal priority share one base. */
  priority: number;
}
export interface Order {
  taxInclusive: boolean;
  shipping: number;
  shippingTaxBp: number;
  lines: Line[];
  discounts: Discount[];
  /** Amounts offered by each tender but the last; one more tender pays the rest. */
  tenders?: number[];
}
/** Refund `qty` units of line `item`. Shipping is item number `lines.length`, with quantity 1. */
export interface RefundRequest { item: number; qty: number }

export interface PricedLine { qty: number; gross: number; discount: number; discounted: number; net: number; tax: number; total: number }
export interface Receipt { amount: number; toTenders: number[] }
export interface Quote {
  subtotal: number; discount: number; tax: number; total: number;
  lines: PricedLine[]; shipping: PricedLine; payments: number[];
  /** One entry per request; `null` means the request was refused and changed nothing. */
  refunds: (Receipt | null)[];
}
