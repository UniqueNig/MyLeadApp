import { z } from "zod";

import { OUTREACH_BASES } from "@/lib/compliance/permission";

const sampleProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).optional(),
    url: z.preprocess(
      (value) => (typeof value === "string" && !value.trim() ? undefined : value),
      z.string().trim().url().max(2048).optional(),
    ),
  })
  .strict();

export const workspaceSettingsInputSchema = z
  .object({
    senderName: z.string().trim().min(1, "Add the name you use with clients.").max(120),
    senderRole: z.string().trim().min(1, "Add your role.").max(120),
    senderBio: z.string().trim().max(1000).default(""),
    portfolioUrl: z
      .string()
      .trim()
      .url("Enter your full portfolio URL.")
      .max(2048)
      .refine((value) => /^https?:\/\//i.test(value), "Use an http:// or https:// URL."),
    techStack: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
    sampleProjects: z
      .array(sampleProjectSchema)
      .max(8, "Keep it to 8 sample projects.")
      .default([]),
    offerDescription: z
      .string()
      .trim()
      .min(1, "Describe the work you actually offer.")
      .max(1000),
    pricingNotes: z.string().trim().max(500).default(""),
    postalAddress: z
      .string()
      .trim()
      .min(10, "Add the postal address that should appear in your emails.")
      .max(500),
    scoreThreshold: z.number().int().min(0).max(100).default(40),
    replyToEmail: z
      .string()
      .trim()
      .max(254)
      .refine(
        (value) => !value || z.string().email().safeParse(value).success,
        "Enter a valid reply-to email.",
      ),
    dailyCap: z.number().int().min(1).max(100).default(20),
    sendWindowStart: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .default("09:00"),
    sendWindowEnd: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .default("16:00"),
    timeZone: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .default("Africa/Lagos")
      .refine((value) => {
        try {
          new Intl.DateTimeFormat("en-US", { timeZone: value });
          return true;
        } catch {
          return false;
        }
      }, "Enter a valid IANA time zone."),
    followUpsEnabled: z.boolean().default(false),
    searchWorldwide: z.boolean().default(true),
    outreachBasis: z.enum(OUTREACH_BASES).default("consent_required"),
  })
  .superRefine((value, context) => {
    if (value.sendWindowEnd <= value.sendWindowStart) {
      context.addIssue({
        code: "custom",
        path: ["sendWindowEnd"],
        message: "The send window end must be after its start.",
      });
    }
  })
  .strict();

export type WorkspaceSettingsInput = z.infer<typeof workspaceSettingsInputSchema>;
