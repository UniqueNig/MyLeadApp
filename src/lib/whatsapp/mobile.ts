// Server-only: tells mobile numbers from landlines so the WhatsApp queue only
// suggests numbers that can plausibly be on WhatsApp. Uses libphonenumber's
// full metadata (kept off the client bundle).

import { parsePhoneNumberFromString } from "libphonenumber-js/max";

import { phoneParts, whatsappDigits } from "@/lib/leads/contact-links";

export type WhatsappNumber =
  { kind: "mobile"; digits: string } | { kind: "landline" } | { kind: "unknown" };

/**
 * The first number in a listing that looks like a mobile line. Many listings
 * hold a landline first and a mobile second, so every number is checked.
 * Numbers that could be either (for example in the US) count as mobile.
 */
export function pickWhatsappNumber(phone?: string, country?: string): WhatsappNumber {
  let sawLandline = false;
  for (const part of phoneParts(phone)) {
    const digits = whatsappDigits(part, country);
    if (!digits) continue;
    const parsed = parsePhoneNumberFromString(`+${digits}`);
    if (!parsed?.isValid()) continue;
    const type = parsed.getType();
    if (type === "MOBILE" || type === "FIXED_LINE_OR_MOBILE" || type === undefined) {
      return { kind: "mobile", digits };
    }
    if (type === "FIXED_LINE" || type === "TOLL_FREE" || type === "SHARED_COST") {
      sawLandline = true;
    }
  }
  return sawLandline ? { kind: "landline" } : { kind: "unknown" };
}
