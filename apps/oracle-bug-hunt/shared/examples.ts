import type { Cart } from "../cart/types.ts";

export const EXAMPLES = [
  {
    id: "empty",
    title: "Empty cart",
    detail: "No lines. The quote is zeros, including handling.",
    cart: { lines: [], couponBps: 0, freeHandlingAtCents: 0 },
  },
  {
    id: "zero-qty",
    title: "Quantity 0",
    detail: "A $2.50 line with quantity 0 adds nothing.",
    cart: { lines: [{ qty: 0, unitCents: 250 }], couponBps: 0, freeHandlingAtCents: 0 },
  },
  {
    id: "coupon",
    title: "One coupon",
    detail: "Two units at $1.00. 50% off, applied once.",
    cart: { lines: [{ qty: 2, unitCents: 100 }], couponBps: 5000, freeHandlingAtCents: 10_000 },
  },
  {
    id: "threshold",
    title: "Free handling",
    detail: "$1.00 after the coupon, free at $1.00.",
    cart: { lines: [{ qty: 1, unitCents: 100 }], couponBps: 0, freeHandlingAtCents: 100 },
  },
] as const satisfies readonly { id: string; title: string; detail: string; cart: Cart }[];

export function exampleById(id: (typeof EXAMPLES)[number]["id"]): Cart {
  switch (id) {
    case "empty":
    case "zero-qty":
    case "coupon":
    case "threshold": {
      const found = EXAMPLES.find((item) => item.id === id);
      if (!found) throw new Error(`missing example ${id}`);
      return found.cart;
    }
    default: {
      const never: never = id;
      throw new Error(`missing example ${never}`);
    }
  }
}
