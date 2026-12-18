import claimsFile from "../../fixtures/claims.json" with { type: "json" };
import { z } from "zod";

import { CLAIM_TAG } from "./labels.ts";

const claimSchema = z.object({
  id: z.string(),
  label: z.string(),
  detail: z.string(),
  tag: z.literal(CLAIM_TAG),
  source: z.string().url(),
  sourceTitle: z.string(),
});

export type Claim = z.infer<typeof claimSchema>;

export const CLAIMS: Claim[] = z.array(claimSchema).parse(claimsFile.items);
