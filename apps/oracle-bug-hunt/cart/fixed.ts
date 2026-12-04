import type { Cart, Quote } from "./types.ts";

const HANDLING_CENTS = 100;

/**
 * Corrected fixture. Same public function as the buggy cart.
 * Hand-authored. The desk copies this file to cart/owned.ts on Fix.
 */
export function quoteCart(cart: Cart): Quote {
  let subtotalCents = 0;
  for (const line of cart.lines) subtotalCents += line.qty * line.unitCents;
  if (subtotalCents === 0) {
    return { subtotalCents: 0, discountCents: 0, handlingCents: 0, totalCents: 0 };
  }
  const discountCents = Math.floor((subtotalCents * cart.couponBps) / 10_000);
  const after = subtotalCents - discountCents;
  const handlingCents = after >= cart.freeHandlingAtCents ? 0 : HANDLING_CENTS;
  return {
    subtotalCents,
    discountCents,
    handlingCents,
    totalCents: after + handlingCents,
  };
}
