// Before an email goes out, makes sure the point it makes is still true.
// Drafts written before the booking/ordering detector was fixed (see
// lib/enrichment/features.ts) could tell a business it lacked something it
// had. Those are re-researched once; if their finding no longer holds, the
// draft is withdrawn and the lead is drafted again from what is really there.

import { leadFinding } from "@/lib/drafts/findings";
import { enrichLeadDocument } from "@/lib/enrichment/run";
import { EmailDraft, type EmailDraftDocument } from "@/models/EmailDraft";
import { Lead, type LeadDocument } from "@/models/Lead";

/** Research done before this time used the old, unreliable detector. */
export const FINDINGS_CHECKED_SINCE = new Date("2026-12-29T00:00:00Z");

export type RecheckResult = { ok: true } | { ok: false; reason: string };

/** Findings that make no claim about what the website lacks. */
const NO_CLAIM = new Set(["no_website"]);

async function initialVersion(draft: EmailDraftDocument) {
  if (draft.sequenceStep === 0) return draft.version;
  const initial = await EmailDraft.findOne({
    leadId: draft.leadId,
    sequenceStep: 0,
    status: "sent",
  })
    .sort({ version: -1 })
    .select("version")
    .lean();
  return initial?.version ?? 1;
}

export async function recheckDraftFinding(
  draft: EmailDraftDocument,
  lead: LeadDocument,
): Promise<RecheckResult> {
  if (!lead.website) return { ok: true };
  if (lead.enrichedAt && lead.enrichedAt >= FINDINGS_CHECKED_SINCE) return { ok: true };

  const version = await initialVersion(draft);
  const before = leadFinding(
    { companyName: lead.companyName, city: lead.city, needSignals: lead.needSignals },
    undefined,
    version - 1,
  );
  if (NO_CLAIM.has(before.key)) return { ok: true };

  try {
    await enrichLeadDocument(lead);
  } catch {
    // The site couldn't be read again right now; leave the draft as it was.
    return { ok: true };
  }

  if (before.key === "none" || before.key === "snapshot") {
    return {
      ok: false,
      reason: "Withdrawn: the email had nothing specific to say about this business.",
    };
  }
  const stillTrue = lead.needSignals.some(
    (signal) => signal.key === before.key && signal.value,
  );
  if (stillTrue) return { ok: true };
  return {
    ok: false,
    reason: `Withdrawn: a fresh check of their website shows “${before.observation}” isn’t true.`.slice(
      0,
      500,
    ),
  };
}

/** Takes a draft out of the queue and lets the lead be drafted again. */
export async function withdrawDraft(draft: EmailDraftDocument, reason: string) {
  await EmailDraft.updateOne(
    { _id: draft._id, status: { $in: ["pending", "approved", "scheduled"] } },
    { $set: { status: "rejected", rejectedAt: new Date(), rejectionReason: reason } },
  );
  if (draft.sequenceStep === 0) {
    await Lead.updateOne(
      { _id: draft.leadId, status: { $in: ["drafted", "approved"] } },
      { $set: { status: "qualified" } },
    );
  }
}

/**
 * Re-checks drafts waiting for approval, a few at a time, so the queue doesn't
 * ask the owner to approve emails that make a wrong claim.
 */
export async function recheckPendingDrafts(limit = 25) {
  const drafts = await EmailDraft.find({ status: "pending" })
    .sort({ createdAt: 1 })
    .limit(200);
  let checked = 0;
  let withdrawn = 0;
  for (const draft of drafts) {
    if (checked >= limit) break;
    const lead = await Lead.findById(draft.leadId);
    if (!lead?.website) continue;
    if (lead.enrichedAt && lead.enrichedAt >= FINDINGS_CHECKED_SINCE) continue;
    checked += 1;
    const result = await recheckDraftFinding(draft, lead);
    if (!result.ok) {
      await withdrawDraft(draft, result.reason);
      withdrawn += 1;
    }
  }
  return { checked, withdrawn };
}

/**
 * Re-researches WhatsApp leads not messaged yet whose research predates the
 * fixed detector, so their ready-made message doesn't make a wrong claim.
 */
export async function recheckWhatsappLeads(
  filter: Record<string, unknown>,
  limit = 25,
) {
  const leads = await Lead.find({
    ...filter,
    website: { $exists: true, $nin: [null, ""] },
    $and: [
      {
        $or: [
          { whatsappOutreach: { $exists: false } },
          { "whatsappOutreach.stage": "opened" },
        ],
      },
      {
        $or: [
          { enrichedAt: { $exists: false } },
          { enrichedAt: { $lt: FINDINGS_CHECKED_SINCE } },
        ],
      },
    ],
  })
    .sort({ _id: 1 })
    .limit(limit);
  let refreshed = 0;
  for (const lead of leads) {
    try {
      await enrichLeadDocument(lead);
      refreshed += 1;
    } catch {
      // Unreadable now; try again on a later run.
    }
  }
  return refreshed;
}
