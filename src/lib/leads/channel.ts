// Which channel a lead can be reached on right now. One place decides, so a
// lead that can't be emailed always shows up on WhatsApp instead of waiting in
// neither list. Server-only (reads the suppression list).

import { isOutreachAllowed, type OutreachBasis } from "@/lib/compliance/permission";
import type { LeadEmailStatus, LeadStatus } from "@/lib/leads/constants";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { Suppression } from "@/models/Suppression";

const PRESENT = { $exists: true, $nin: [null, ""] };

/** Permission was recorded for the address the lead has now. */
const PERMISSION_RECORDED = {
  $expr: {
    $eq: [
      { $toLower: { $ifNull: ["$contactPermission.email", "none"] } },
      { $toLower: { $ifNull: ["$email", ""] } },
    ],
  },
};

/** Leads the owner may email under their outreach rule (see isOutreachAllowed). */
export function emailableFilter(basis: OutreachBasis | undefined) {
  const base = {
    email: PRESENT,
    emailSourceUrl: PRESENT,
    emailStatus: { $in: ["valid", "unverified"] as LeadEmailStatus[] },
  };
  if (basis === "all_published") return base;
  if (basis === "published_business_inboxes") {
    return { ...base, $or: [PERMISSION_RECORDED, { emailType: "generic" as const }] };
  }
  return { ...base, ...PERMISSION_RECORDED };
}

/**
 * Leads to reach on WhatsApp: they list a phone, they can't be emailed yet, and
 * they never opted out. Covers businesses with no email at all, and those whose
 * email needs permission first or failed its check.
 */
export async function whatsappFilter(basis: OutreachBasis | undefined) {
  const suppressed = await Suppression.find().select("type normalizedValue").lean();
  const values = (type: "email" | "domain") =>
    suppressed.filter((item) => item.type === type).map((item) => item.normalizedValue);
  const domains = values("domain");
  return {
    phone: PRESENT,
    status: { $in: ["new", "qualified", "drafted"] as LeadStatus[] },
    $nor: [
      emailableFilter(basis),
      { email: { $in: values("email") } },
      { domain: { $in: domains } },
      {
        $expr: {
          $in: [
            { $arrayElemAt: [{ $split: [{ $ifNull: ["$email", ""] }, "@"] }, 1] },
            domains,
          ],
        },
      },
    ],
  };
}

/** Pending drafts the owner can act on. Ones still waiting for permission don't count. */
export async function countReviewableDrafts(basis: OutreachBasis | undefined) {
  const drafts = await EmailDraft.find({ status: "pending" }).select("leadId").lean();
  if (!drafts.length) return 0;
  const leads = await Lead.find({ _id: { $in: drafts.map((draft) => draft.leadId) } })
    .select("email emailSourceUrl emailType contactPermission")
    .lean();
  const allowed = new Set(
    leads
      .filter((lead) => isOutreachAllowed(lead, basis))
      .map((lead) => lead._id.toString()),
  );
  return drafts.filter((draft) => allowed.has(draft.leadId.toString())).length;
}
