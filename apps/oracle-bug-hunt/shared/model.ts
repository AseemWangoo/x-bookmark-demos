import type { Cart, Quote } from "../cart/types.ts";

const HANDLING_CENTS = 100;

export function subtotalCents(cart: Cart): number {
  let subtotal = 0;
  for (const line of cart.lines) subtotal += line.qty * line.unitCents;
  return subtotal;
}

export function isPriced(cart: Cart): boolean {
  return cart.lines.length > 0 && cart.lines.every((line) => line.qty >= 1) && subtotalCents(cart) > 0;
}

/** Independent pricing model. Not the production cart. */
export function owedQuote(cart: Cart): Quote {
  const subtotal = subtotalCents(cart);
  if (subtotal === 0) {
    return { subtotalCents: 0, discountCents: 0, handlingCents: 0, totalCents: 0 };
  }
  const discountCents = Math.floor((subtotal * cart.couponBps) / 10_000);
  const after = subtotal - discountCents;
  const handlingCents = after >= cart.freeHandlingAtCents ? 0 : HANDLING_CENTS;
  return {
    subtotalCents: subtotal,
    discountCents,
    handlingCents,
    totalCents: after + handlingCents,
  };
}
