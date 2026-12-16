export const QUEUES = ["billing", "bug", "sales", "spam"] as const;

export type Queue = (typeof QUEUES)[number];

export const URGENCY_LEVELS = [
  "Not urgent.",
  "Low urgency.",
  "Normal urgency.",
  "High urgency.",
  "Critical, act now.",
] as const;

export const ROUTE_QUESTIONS = {
  queue: {
    type: "choice" as const,
    instructions: "Which queue should handle this item?",
    criteria: {
      billing: "Invoices, payments, refunds, charges.",
      bug: "Something is broken or not working.",
      sales: "Pricing, demos, buying, upgrades.",
      spam: "Unsolicited marketing, scams, irrelevant promotions.",
    },
  },
  needs_human: {
    type: "noul" as const,
    instructions: "Does this item need a human to reply today?",
  },
  urgency: {
    type: "score" as const,
    instructions: "How urgent is this item?",
    criteria: [...URGENCY_LEVELS],
  },
};

export function urgencyLegend(): Record<string, string> {
  return Object.fromEntries(URGENCY_LEVELS.map((level, index) => [String(index), level]));
}
