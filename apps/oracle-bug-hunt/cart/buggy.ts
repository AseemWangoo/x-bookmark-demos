import type { Cart, Quote } from "./types.ts";

const HANDLING_CENTS = 100;

/**
 * Fixture implementation with edge-case bugs. Hand-authored.
 * The desk copies this file to cart/owned.ts before a buggy run.
 */
export function quoteCart(cart: Cart): Quote {
  let subtotalCents = 0;
  for (const line of cart.lines) {
    const qty = line.qty === 0 ? 1 : line.qty;
    subtotalCents += qty * line.unitCents;
  }
  const once = Math.floor((subtotalCents * cart.couponBps) / 10_000);
  const discountCents = once + Math.floor(((subtotalCents - once) * cart.couponBps) / 10_000);
  const after = subtotalCents - discountCents;
  const handlingCents = after > cart.freeHandlingAtCents ? 0 : HANDLING_CENTS;
  return {
    subtotalCents,
    discountCents,
    handlingCents,
    totalCents: after + handlingCents,
  };
}
