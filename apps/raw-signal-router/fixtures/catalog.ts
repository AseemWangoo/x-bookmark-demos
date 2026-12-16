import { paidTierCost } from "../shared/cost.ts";
import {
  COST_LABEL,
  LATENCY_RECORDED,
  MODEL_ID,
  OUTPUT_COST_LABEL,
  RECORDED_HAND_AUTHORED,
  URGENCY_NOTE,
} from "../shared/labels.ts";
import { mapMime, type BlockType } from "../shared/mime.ts";
import { QUEUES, urgencyLegend, type Queue } from "../shared/questions.ts";
import type { AnswersView, DecideHit, UsageView } from "../shared/types.ts";
import { urgencyOnScale } from "../shared/urgency.ts";

export type SampleSpec = {
  name: string;
  mime: string;
  title: string;
  note: string;
  lines: string[];
  speech: string | null;
  queue: Queue;
  queueConfidence: number;
  noul: number;
  urgency: [number, number, number, number, number];
  latencyMs: number;
  inputTokens: number;
};

const CRITICAL: SampleSpec["urgency"] = [0.02, 0.03, 0.07, 0.28, 0.6];
const HIGH: SampleSpec["urgency"] = [0.04, 0.08, 0.16, 0.47, 0.25];
const NORMAL: SampleSpec["urgency"] = [0.06, 0.14, 0.55, 0.18, 0.07];
const LOW: SampleSpec["urgency"] = [0.2, 0.52, 0.18, 0.07, 0.03];
const NONE: SampleSpec["urgency"] = [0.68, 0.2, 0.07, 0.03, 0.02];

export const SAMPLES: SampleSpec[] = [
  {
    name: "billing-invoice-4412.pdf",
    mime: "application/pdf",
    title: "Invoice 4412",
    note: "Northwind Paper invoice, $1,240 past due.",
    lines: ["INVOICE 4412", "NORTHWIND PAPER CO.", "AMOUNT DUE $1,240.00", "NET 15, NOW PAST DUE", "BILL TO HARBOR DESK"],
    speech: null,
    queue: "billing",
    queueConfidence: 0.91,
    noul: 0.88,
    urgency: CRITICAL,
    latencyMs: 264,
    inputTokens: 1420,
  },
  {
    name: "billing-refund-882.pdf",
    mime: "application/pdf",
    title: "Refund 882",
    note: "Refund request for an $86.40 charge.",
    lines: ["REFUND REQUEST 882", "HARBOR DESK LLC", "CHARGE $86.40 ON 2 DEC", "PLEASE REFUND THE CARD", "BILLING QUEUE"],
    speech: null,
    queue: "billing",
    queueConfidence: 0.85,
    noul: 0.41,
    urgency: NORMAL,
    latencyMs: 231,
    inputTokens: 1180,
  },
  {
    name: "bug-checkout-dead.pdf",
    mime: "application/pdf",
    title: "Checkout dead",
    note: "Pay button does nothing on order 8831.",
    lines: ["BUG CHECKOUT DEAD", "PAY BUTTON DOES NOTHING", "ORDER 8831 IS STUCK", "SPINNER NEVER STOPS", "BUILD 2044"],
    speech: null,
    queue: "bug",
    queueConfidence: 0.94,
    noul: 0.94,
    urgency: CRITICAL,
    latencyMs: 288,
    inputTokens: 1560,
  },
  {
    name: "bug-typo-label.pdf",
    mime: "application/pdf",
    title: "Label typo",
    note: "Settings label says Acount. Cosmetic.",
    lines: ["BUG LABEL TYPO", "SETTINGS SAYS ACOUNT", "SHOULD SAY ACCOUNT", "NO DATA LOSS", "COSMETIC ONLY"],
    speech: null,
    queue: "bug",
    queueConfidence: 0.76,
    noul: 0.18,
    urgency: LOW,
    latencyMs: 214,
    inputTokens: 980,
  },
  {
    name: "sales-quote-40-seats.pdf",
    mime: "application/pdf",
    title: "Quote, 40 seats",
    note: "Lumen Goods wants team-plan pricing.",
    lines: ["QUOTE REQUEST", "LUMEN GOODS", "40 SEATS TEAM PLAN", "PRICING THIS WEEK", "DEMO ASKED"],
    speech: null,
    queue: "sales",
    queueConfidence: 0.88,
    noul: 0.73,
    urgency: HIGH,
    latencyMs: 252,
    inputTokens: 1340,
  },
  {
    name: "spam-cruise-flyer.pdf",
    mime: "application/pdf",
    title: "Cruise flyer",
    note: "Unsolicited free-cruise promotion.",
    lines: ["FREE CRUISE", "YOU WERE SELECTED", "PRESS ONE TO CLAIM", "UNSOLICITED PROMO", "NOT A CUSTOMER"],
    speech: null,
    queue: "spam",
    queueConfidence: 0.97,
    noul: 0.06,
    urgency: NONE,
    latencyMs: 198,
    inputTokens: 1100,
  },
  {
    name: "billing-portal-charge.png",
    mime: "image/png",
    title: "Portal charge",
    note: "Billing portal screenshot, $240 receipt.",
    lines: ["BILLING PORTAL", "CARD CHARGED $240.00", "INVOICE 4408", "RECEIPT READY", "HARBOR DESK"],
    speech: null,
    queue: "billing",
    queueConfidence: 0.88,
    noul: 0.79,
    urgency: HIGH,
    latencyMs: 301,
    inputTokens: 1680,
  },
  {
    name: "billing-past-due.png",
    mime: "image/png",
    title: "Past due",
    note: "Screenshot of invoice 4390, $640 overdue.",
    lines: ["PAST DUE", "INVOICE 4390", "$640.00 OVERDUE", "PAY BILLING TODAY", "NORTHWIND PAPER"],
    speech: null,
    queue: "billing",
    queueConfidence: 0.91,
    noul: 0.91,
    urgency: CRITICAL,
    latencyMs: 276,
    inputTokens: 1510,
  },
  {
    name: "bug-blank-checkout.png",
    mime: "image/png",
    title: "Blank checkout",
    note: "Screenshot of a blank pay button.",
    lines: ["CHECKOUT", "BUTTON IS BLANK", "CLICK DOES NOTHING", "BUILD 2044", "CUSTOMER BLOCKED"],
    speech: null,
    queue: "bug",
    queueConfidence: 0.91,
    noul: 0.87,
    urgency: HIGH,
    latencyMs: 319,
    inputTokens: 1740,
  },
  {
    name: "bug-stack-trace.png",
    mime: "image/png",
    title: "Stack trace",
    note: "Screenshot of TypeError inside pay().",
    lines: ["STACK TRACE", "TYPEERROR NULL", "AT PAY()", "CHECKOUT CRASH", "BUILD 2044"],
    speech: null,
    queue: "bug",
    queueConfidence: 0.94,
    noul: 0.96,
    urgency: CRITICAL,
    latencyMs: 342,
    inputTokens: 1890,
  },
  {
    name: "sales-pricing-page.png",
    mime: "image/png",
    title: "Pricing page",
    note: "Screenshot of a team-plan pricing inquiry.",
    lines: ["PRICING", "TEAM PLAN $18 SEAT", "NEED A DEMO", "LUMEN GOODS", "40 SEATS"],
    speech: null,
    queue: "sales",
    queueConfidence: 0.82,
    noul: 0.58,
    urgency: NORMAL,
    latencyMs: 247,
    inputTokens: 1620,
  },
  {
    name: "spam-crypto-banner.png",
    mime: "image/png",
    title: "Crypto banner",
    note: "Screenshot of an unsolicited airdrop ad.",
    lines: ["CRYPTO AIRDROP", "GUARANTEED RETURNS", "CLICK TO CLAIM", "UNSOLICITED AD", "IGNORE"],
    speech: null,
    queue: "spam",
    queueConfidence: 0.97,
    noul: 0.04,
    urgency: NONE,
    latencyMs: 221,
    inputTokens: 1470,
  },
  {
    name: "billing-voicemail-overdue.wav",
    mime: "audio/wav",
    title: "Overdue voicemail",
    note: "Voicemail from Mara at Northwind about invoice 4412.",
    lines: ["VOICEMAIL", "INVOICE 4412", "PAST DUE", "NORTHWIND PAPER"],
    speech:
      "This is Mara at Northwind Paper. Invoice 4412 for twelve hundred forty dollars is past due. Please call billing today.",
    queue: "billing",
    queueConfidence: 0.88,
    noul: 0.84,
    urgency: HIGH,
    latencyMs: 356,
    inputTokens: 2100,
  },
  {
    name: "bug-voicemail-broken.wav",
    mime: "audio/wav",
    title: "Broken checkout",
    note: "Voicemail: the pay button does nothing.",
    lines: ["VOICEMAIL", "CHECKOUT BROKEN", "ORDER 8831"],
    speech: "The checkout button does nothing. I click pay and the spinner never stops. Order 8831.",
    queue: "bug",
    queueConfidence: 0.91,
    noul: 0.92,
    urgency: CRITICAL,
    latencyMs: 371,
    inputTokens: 1980,
  },
  {
    name: "sales-voicemail-demo.wav",
    mime: "audio/wav",
    title: "Demo request",
    note: "Voicemail from Priya asking for a 40-seat demo.",
    lines: ["VOICEMAIL", "DEMO REQUEST", "40 SEATS"],
    speech: "We want a demo of the team plan for forty seats. This is Priya at Lumen Goods.",
    queue: "sales",
    queueConfidence: 0.85,
    noul: 0.69,
    urgency: HIGH,
    latencyMs: 334,
    inputTokens: 1860,
  },
  {
    name: "sales-voicemail-seats.wav",
    mime: "audio/wav",
    title: "Add seats",
    note: "Voicemail asking to add twelve seats before Friday.",
    lines: ["VOICEMAIL", "ADD 12 SEATS", "BEFORE FRIDAY"],
    speech: "Can we add twelve seats before Friday? Our trial ends tomorrow.",
    queue: "sales",
    queueConfidence: 0.82,
    noul: 0.77,
    urgency: HIGH,
    latencyMs: 318,
    inputTokens: 1760,
  },
  {
    name: "spam-robocall.wav",
    mime: "audio/wav",
    title: "Cruise robocall",
    note: "Robocall offering a free cruise.",
    lines: ["ROBOCALL", "FREE CRUISE", "PRESS ONE"],
    speech: "Congratulations, you have been selected for a free cruise. Press one to claim your prize.",
    queue: "spam",
    queueConfidence: 0.97,
    noul: 0.05,
    urgency: NONE,
    latencyMs: 289,
    inputTokens: 1640,
  },
  {
    name: "spam-warranty.wav",
    mime: "audio/wav",
    title: "Warranty pitch",
    note: "Unsolicited car-warranty call.",
    lines: ["ROBOCALL", "CAR WARRANTY", "UNSOLICITED"],
    speech: "Your car warranty is about to expire. This is an unsolicited offer. Call now.",
    queue: "spam",
    queueConfidence: 0.94,
    noul: 0.09,
    urgency: LOW,
    latencyMs: 305,
    inputTokens: 1720,
  },
  {
    name: "billing-overdue-clip.mp4",
    mime: "video/mp4",
    title: "Overdue clip",
    note: "Short clip of a past-due balance, $1,240.",
    lines: ["PAST DUE", "$1,240.00", "CALL BILLING", "INVOICE 4412"],
    speech: null,
    queue: "billing",
    queueConfidence: 0.91,
    noul: 0.9,
    urgency: CRITICAL,
    latencyMs: 412,
    inputTokens: 3640,
  },
  {
    name: "bug-spinner-clip.mp4",
    mime: "video/mp4",
    title: "Stuck spinner",
    note: "Short clip of a checkout spinner that never finishes.",
    lines: ["CHECKOUT", "SPINNER STUCK", "PAY DOES NOTHING", "ORDER 8831"],
    speech: null,
    queue: "bug",
    queueConfidence: 0.88,
    noul: 0.85,
    urgency: HIGH,
    latencyMs: 438,
    inputTokens: 3480,
  },
  {
    name: "sales-upgrade-clip.mp4",
    mime: "video/mp4",
    title: "Upgrade clip",
    note: "Short clip asking to upgrade twelve seats.",
    lines: ["UPGRADE", "TEAM PLAN", "12 SEATS", "BEFORE FRIDAY"],
    speech: null,
    queue: "sales",
    queueConfidence: 0.85,
    noul: 0.55,
    urgency: NORMAL,
    latencyMs: 388,
    inputTokens: 2980,
  },
  {
    name: "sales-demo-clip.mp4",
    mime: "video/mp4",
    title: "Demo clip",
    note: "Short clip requesting a Friday demo.",
    lines: ["BOOK A DEMO", "40 SEATS", "LUMEN GOODS", "FRIDAY"],
    speech: null,
    queue: "sales",
    queueConfidence: 0.82,
    noul: 0.71,
    urgency: HIGH,
    latencyMs: 426,
    inputTokens: 3310,
  },
  {
    name: "spam-giveaway-clip.mp4",
    mime: "video/mp4",
    title: "Giveaway clip",
    note: "Short unsolicited prize clip.",
    lines: ["YOU WON", "CLAIM PRIZE", "NOT A CUSTOMER", "UNSOLICITED"],
    speech: null,
    queue: "spam",
    queueConfidence: 0.97,
    noul: 0.07,
    urgency: NONE,
    latencyMs: 367,
    inputTokens: 2860,
  },
  {
    name: "spam-lottery-clip.mp4",
    mime: "video/mp4",
    title: "Lottery clip",
    note: "Short unsolicited lottery clip.",
    lines: ["LOTTERY", "CALL NOW", "UNSOLICITED", "IGNORE"],
    speech: null,
    queue: "spam",
    queueConfidence: 0.94,
    noul: 0.08,
    urgency: NONE,
    latencyMs: 351,
    inputTokens: 2740,
  },
];

export function sampleByName(name: string): SampleSpec | undefined {
  return SAMPLES.find((sample) => sample.name === name);
}

export function blockForSample(sample: SampleSpec): BlockType {
  const mapped = mapMime(sample.mime);
  if (!mapped) throw new Error(`Sample ${sample.name} has no block type.`);
  return mapped.block;
}

function choiceProbabilities(choice: Queue, confidence: number): Record<Queue, number> {
  const others = QUEUES.filter((queue) => queue !== choice);
  const share = Math.round(((1 - confidence) / others.length) * 10000) / 10000;
  const probabilities: Record<Queue, number> = {
    billing: share,
    bug: share,
    sales: share,
    spam: share,
  };
  const used = share * others.length;
  probabilities[choice] = Math.round((1 - used) * 10000) / 10000;
  return probabilities;
}

function scoreStats(levels: SampleSpec["urgency"]): { score: number; confidence: number } {
  let score = 0;
  let confidence = 0;
  for (let index = 0; index < levels.length; index += 1) {
    const weight = levels[index] ?? 0;
    score += index * weight;
    if (weight > confidence) confidence = weight;
  }
  return { score, confidence };
}

export function recordedAnswers(sample: SampleSpec): AnswersView {
  const scored = scoreStats(sample.urgency);
  const noulConfidence = Math.max(sample.noul, 1 - sample.noul);
  const probabilities = Object.fromEntries(sample.urgency.map((weight, index) => [String(index), weight]));
  return {
    queue: {
      type: "choice",
      choice: sample.queue,
      probabilities: choiceProbabilities(sample.queue, sample.queueConfidence),
      confidence: sample.queueConfidence,
    },
    needs_human: {
      type: "noul",
      noul: sample.noul,
      confidence: Math.round(noulConfidence * 10000) / 10000,
      yes: sample.noul >= 0.5,
    },
    urgency: {
      type: "score",
      score: scored.score,
      display: urgencyOnScale(scored.score),
      displayNote: URGENCY_NOTE,
      probabilities,
      legend: urgencyLegend(),
      confidence: scored.confidence,
    },
  };
}

export function recordedUsage(sample: SampleSpec): UsageView {
  return {
    totalInputTokens: sample.inputTokens,
    totalOutputTokens: 0,
    totalTokens: sample.inputTokens,
    inputTokensByModality: [{ modality: blockForSample(sample), tokens: sample.inputTokens }],
  };
}

export function recordedHit(sample: SampleSpec): DecideHit {
  const usage = recordedUsage(sample);
  const cost = paidTierCost(usage.totalInputTokens, usage.totalOutputTokens);
  const mapped = mapMime(sample.mime);
  if (!mapped) throw new Error(`Sample ${sample.name} mime is not routable.`);
  return {
    ok: true,
    mode: "recorded",
    provenance: RECORDED_HAND_AUTHORED,
    model: MODEL_ID,
    fallback: null,
    file: { name: sample.name, mime: mapped.mimeType, blockType: mapped.block },
    answers: recordedAnswers(sample),
    usage,
    latencyMs: sample.latencyMs,
    latencyLabel: LATENCY_RECORDED,
    inputCostUsd: cost.inputCostUsd,
    outputCostUsd: 0,
    costUsd: cost.totalCostUsd,
    costLabel: COST_LABEL,
    outputCostLabel: OUTPUT_COST_LABEL,
  };
}

export function recordedDocument(sample: SampleSpec) {
  const hit = recordedHit(sample);
  return {
    provenance: hit.provenance,
    latencyMs: hit.latencyMs,
    latencyLabel: hit.latencyLabel,
    usage: {
      total_input_tokens: hit.usage.totalInputTokens,
      total_output_tokens: 0,
      total_tokens: hit.usage.totalTokens,
      input_tokens_by_modality: hit.usage.inputTokensByModality,
    },
    answers: hit.answers,
  };
}
