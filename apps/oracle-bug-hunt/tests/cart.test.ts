import { describe, expect, test } from "bun:test";

import { quoteCart as quoteBuggy } from "../cart/buggy.ts";
import { quoteCart as quoteFixed } from "../cart/fixed.ts";
import { exampleById } from "../shared/examples.ts";
import { owedQuote } from "../shared/model.ts";
import type { Cart } from "../cart/types.ts";

describe("fixed cart matches the independent model", () => {
  test("grid of non-negative cents", () => {
    for (const qty of [0, 1, 2, 4]) {
      for (const unitCents of [0, 1, 40, 100, 250]) {
        for (const couponBps of [0, 1, 5000, 10_000]) {
          for (const freeHandlingAtCents of [0, 1, 100, 10_000]) {
            const cart: Cart = { lines: [{ qty, unitCents }], couponBps, freeHandlingAtCents };
            expect(quoteFixed(cart)).toEqual(owedQuote(cart));
          }
        }
      }
    }
    expect(quoteFixed(exampleById("empty"))).toEqual(owedQuote(exampleById("empty")));
  });
});

describe("buggy cart misses the laws", () => {
  test("empty cart charges handling", () => {
    const cart = exampleById("empty");
    expect(owedQuote(cart).totalCents).toBe(0);
    expect(quoteBuggy(cart).handlingCents).toBe(100);
  });

  test("quantity 0 is counted", () => {
    const cart = exampleById("zero-qty");
    expect(owedQuote(cart).subtotalCents).toBe(0);
    expect(quoteBuggy(cart).subtotalCents).toBe(250);
  });

  test("coupon is applied twice", () => {
    const cart = exampleById("coupon");
    expect(owedQuote(cart).discountCents).toBe(100);
    expect(quoteBuggy(cart).discountCents).toBe(150);
  });

  test("free handling is strict greater-than", () => {
    const cart = exampleById("threshold");
    expect(owedQuote(cart).handlingCents).toBe(0);
    expect(quoteBuggy(cart).handlingCents).toBe(100);
  });
});
