// Removes discovered leads that can't be contacted, so the lead list only holds
// businesses worth the owner's time. Runs during daily preparation.
//
// A lead is removed only when ALL of these hold:
// - it came from map discovery (leads the owner added or imported are kept);
// - it is still "new" or "qualified" (never anything in a conversation);
// - it is older than the grace period;
// - it has no email;
// - its website, if any, was already researched without finding an email;
// - it has no mobile number (landlines are rarely on WhatsApp), or the owner
//   marked it "Not on WhatsApp".

import { pickWhatsappNumber } from "@/lib/whatsapp/mobile";
import type { LeadStatus } from "@/lib/leads/constants";
import { DismissedPlace } from "@/models/DismissedPlace";
import { Lead } from "@/models/Lead";

export const UNREACHABLE_GRACE_DAYS = 10;
const MAX_PER_RUN = 500;

export async function removeUnreachableLeads(now = new Date()) {
  const cutoff = new Date(now.getTime() - UNREACHABLE_GRACE_DAYS * 24 * 60 * 60 * 1000);
  const candidates = await Lead.find({
    source: "openstreetmap",
    status: { $in: ["new", "qualified"] as LeadStatus[] },
    createdAt: { $lt: cutoff },
    email: { $in: [null, ""] },
    $or: [{ website: { $in: [null, ""] } }, { enrichedAt: { $exists: true } }],
    "whatsappOutreach.stage": {
      $nin: ["opened", "messaged", "followed_up", "replied", "agreed"],
    },
  })
    .select({ placeId: 1, companyName: 1, phone: 1, country: 1, whatsappOutreach: 1 })
    .limit(MAX_PER_RUN);

  const unreachable = candidates.filter(
    (lead) =>
      lead.whatsappOutreach?.stage === "not_on_whatsapp" ||
      pickWhatsappNumber(lead.phone, lead.country).kind !== "mobile",
  );
  if (!unreachable.length) return 0;

  const places = unreachable.filter((lead) => lead.placeId);
  if (places.length) {
    await DismissedPlace.bulkWrite(
      places.map((lead) => ({
        updateOne: {
          filter: { placeId: lead.placeId! },
          update: {
            $setOnInsert: {
              placeId: lead.placeId!,
              companyName: lead.companyName,
              reason: "unreachable" as const,
              dismissedAt: now,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }
  const result = await Lead.deleteMany({
    _id: { $in: unreachable.map((lead) => lead._id) },
  });
  return result.deletedCount ?? 0;
}
