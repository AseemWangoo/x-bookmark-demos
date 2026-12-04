export type Line = {
  qty: number;
  unitCents: number;
};

export type Cart = {
  lines: readonly Line[];
  /** One coupon, in basis points. 1000 is 10%. Never stacked. */
  couponBps: number;
  /** Post-discount subtotal at or above this skips the handling fee. */
  freeHandlingAtCents: number;
};

export type Quote = {
  subtotalCents: number;
  discountCents: number;
  handlingCents: number;
  totalCents: number;
};
