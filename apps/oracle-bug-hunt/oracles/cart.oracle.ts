import { configureOracles, differs, oracleProperty, pass } from "@tanstack/oracles";
import fc from "fast-check";

import { quoteCart } from "../cart/owned.ts";
import type { Cart, Quote } from "../cart/types.ts";
import { exampleById } from "../shared/examples.ts";
import { lawText } from "../shared/laws.ts";
import { isPriced, owedQuote, subtotalCents } from "../shared/model.ts";

// oracle-gaps reads `owns` statically (owners.mjs). Each call below keeps a
// literal list of literal strings. Do not move those arrays into a variable.
configureOracles({
  registry: ["cart.zero-units", "cart.coupon-once", "cart.handling-threshold"],
});

const line = fc.record({
  qty: fc.integer({ min: 0, max: 4 }),
  unitCents: fc.integer({ min: 0, max: 250 }),
});

const cartArbitrary: fc.Arbitrary<Cart> = fc.record({
  lines: fc.array(line, { minLength: 0, maxLength: 2 }),
  couponBps: fc.oneof(
    { weight: 2, arbitrary: fc.constant(0) },
    { weight: 3, arbitrary: fc.integer({ min: 1, max: 10_000 }) },
  ),
  freeHandlingAtCents: fc.integer({ min: 0, max: 10_000 }),
});

const zeroQuote: Quote = {
  subtotalCents: 0,
  discountCents: 0,
  handlingCents: 0,
  totalCents: 0,
};

function drive(cart: Cart, observe: (checkpoint: string, value: unknown) => void): void {
  observe("quote", quoteCart(cart));
}

function quoted(observations: readonly { checkpoint: string; value: unknown }[]): unknown {
  return observations.find((item) => item.checkpoint === "quote")?.value;
}

function isQuote(value: unknown): value is Quote {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.subtotalCents === "number" &&
    typeof record.discountCents === "number" &&
    typeof record.handlingCents === "number" &&
    typeof record.totalCents === "number"
  );
}

function pick(value: unknown, keys: readonly (keyof Quote)[]): unknown {
  if (!isQuote(value)) return value;
  const picked: Partial<Quote> = {};
  for (const key of keys) picked[key] = value[key];
  return picked;
}

function mismatch(actual: unknown, expected: unknown): string {
  return `owed ${JSON.stringify(expected)} but observed ${JSON.stringify(actual)}`;
}

oracleProperty({
  id: "cart.zero-units",
  law: lawText("cart.zero-units"),
  owns: ["cart/owned.ts"],
  timeout: 12_000,
  histories: {
    arbitrary: cartArbitrary,
    runs: 30,
    fixedSeeds: [],
    fixed: [
      { name: "empty", history: exampleById("empty") },
      { name: "zero-qty", history: exampleById("zero-qty") },
    ],
  },
  model: () => zeroQuote,
  driver: drive,
  check: (cart, observations, expected) => {
    if (subtotalCents(cart) !== 0) return pass;
    const actual = quoted(observations);
    return differs("quote", "zero units", actual, expected, mismatch(actual, expected)) ?? pass;
  },
});

oracleProperty({
  id: "cart.coupon-once",
  law: lawText("cart.coupon-once"),
  owns: ["cart/owned.ts"],
  timeout: 12_000,
  histories: {
    arbitrary: cartArbitrary,
    runs: 30,
    fixedSeeds: [],
    fixed: [{ name: "half-off", history: exampleById("coupon") }],
  },
  model: (cart) => {
    const owed = owedQuote(cart);
    return { subtotalCents: owed.subtotalCents, discountCents: owed.discountCents };
  },
  driver: drive,
  check: (cart, observations, expected) => {
    if (!isPriced(cart)) return pass;
    const actual = pick(quoted(observations), ["subtotalCents", "discountCents"]);
    return differs("quote", "coupon once", actual, expected, mismatch(actual, expected)) ?? pass;
  },
});

oracleProperty({
  id: "cart.handling-threshold",
  law: lawText("cart.handling-threshold"),
  owns: ["cart/owned.ts"],
  timeout: 12_000,
  histories: {
    arbitrary: cartArbitrary,
    runs: 30,
    fixedSeeds: [],
    fixed: [{ name: "at-threshold", history: exampleById("threshold") }],
  },
  model: (cart) => ({ handlingCents: owedQuote(cart).handlingCents }),
  driver: drive,
  check: (cart, observations, expected) => {
    if (!isPriced(cart)) return pass;
    const actual = pick(quoted(observations), ["handlingCents"]);
    return differs("quote", "handling threshold", actual, expected, mismatch(actual, expected)) ?? pass;
  },
});
