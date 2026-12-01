import { z } from "zod";

import { EMAIL_TYPES, LEAD_STATUSES } from "@/lib/leads/constants";
import { CONTACT_FILTERS } from "@/lib/leads/readiness";

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

function optionalText(maxLength: number) {
  return z.preprocess(blankToUndefined, z.string().trim().max(maxLength).optional());
}

const optionalWebsite = z.preprocess(
  blankToUndefined,
  z
    .string()
    .trim()
    .max(2048)
    .url("Enter a full website URL, such as https://example.com.")
    .refine(
      (value) => /^https?:\/\//i.test(value),
      "Website URLs must start with http:// or https://.",
    )
    .optional(),
);

const optionalEmailSourceUrl = z.preprocess(
  blankToUndefined,
  z
    .string()
    .trim()
    .max(2048)
    .url("Enter the page where this email is publicly listed.")
    .refine(
      (value) => /^https?:\/\//i.test(value),
      "Email source URLs must start with http:// or https://.",
    )
    .optional(),
);

const optionalEmailType = z.preprocess(blankToUndefined, z.enum(EMAIL_TYPES).optional());
const optionalStatus = z.preprocess(blankToUndefined, z.enum(LEAD_STATUSES).optional());

export const leadInputSchema = z
  .object({
    companyName: z.string().trim().min(1, "Company name is required.").max(160),
    website: optionalWebsite,
    contactName: optionalText(120),
    contactRole: optionalText(120),
    email: optionalText(254),
    emailSourceUrl: optionalEmailSourceUrl,
    emailType: optionalEmailType,
    niche: optionalText(120),
    address: optionalText(240),
    city: optionalText(120),
    country: optionalText(120),
    phone: optionalText(60),
    status: optionalStatus,
    nextActionAt: z.preprocess(
      blankToUndefined,
      z.string().date("Choose a valid next-action date.").optional(),
    ),
    notes: optionalText(4000),
  })
  .strict();

export type LeadInput = z.infer<typeof leadInputSchema>;

export const leadListQuerySchema = z.object({
  q: optionalText(100),
  status: optionalStatus,
  contact: z.preprocess(blankToUndefined, z.enum(CONTACT_FILTERS).optional()),
});

export const csvImportSchema = z
  .object({
    csvText: z.string().min(1, "Choose a CSV file to import.").max(1_000_000),
  })
  .strict();
