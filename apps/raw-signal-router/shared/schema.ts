import { z } from "zod";

export const decideSchema = z
  .object({
    mode: z.enum(["recorded", "live"]),
    sample: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .regex(/^[a-z0-9][a-z0-9.-]*$/)
      .optional(),
    file: z
      .object({
        name: z.string().trim().min(1).max(180),
        mime: z.string().trim().min(1).max(120),
        dataBase64: z.string().trim().min(1).max(12_000_000),
      })
      .optional(),
  })
  .refine((value) => Boolean(value.sample || value.file), {
    message: "Send a sample name or a file.",
  });

export type DecideBody = z.infer<typeof decideSchema>;
