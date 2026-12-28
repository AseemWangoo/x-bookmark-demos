export const TASK_STEPS = [
  { id: "open", action: "Open Corner shop", checkpoint: false },
  { id: "snapshot-home", action: "Snapshot shop", checkpoint: true },
  { id: "search", action: "Search for mug", checkpoint: false },
  { id: "snapshot-search", action: "Snapshot search results", checkpoint: true },
  { id: "add-mug", action: "Add Ceramic mug", checkpoint: false },
  { id: "add-tote", action: "Add Linen tote", checkpoint: false },
  { id: "open-cart", action: "Open cart", checkpoint: false },
  { id: "snapshot-cart", action: "Snapshot cart", checkpoint: true },
  { id: "checkout", action: "Open checkout", checkpoint: false },
  { id: "fill-name", action: "Fill checkout name", checkpoint: false },
  { id: "delivery", action: "Choose express delivery", checkpoint: false },
  { id: "place-order", action: "Place order", checkpoint: false },
  { id: "snapshot-confirm", action: "Snapshot confirmation", checkpoint: true },
  { id: "verify", action: "Verify confirmation text", checkpoint: false },
] as const;

export type TaskStepId = (typeof TASK_STEPS)[number]["id"];

export const SEARCH_QUERY = "mug";
export const CHECKOUT_NAME = "Ada Lovelace";
export const DELIVERY_VALUE = "express";
export const CONFIRMATION_TEXT = "Order confirmed";
export const MUG_NAME = "Ceramic mug";
export const TOTE_NAME = "Linen tote";

export function taskStepIds(): TaskStepId[] {
  return TASK_STEPS.map((step) => step.id);
}

export function checkpointIds(): TaskStepId[] {
  return TASK_STEPS.filter((step) => step.checkpoint).map((step) => step.id);
}
