// Before an email goes out, makes sure the point it makes is still true.
// Drafts written before the booking/ordering detector was fixed (see
// lib/enrichment/features.ts) could tell a business it lacked something it
// had. Those are re-researched once; if their finding no longer holds, the
// draft is withdrawn and the lead is drafted again from what is really there.

import { leadFinding } from "@/lib/drafts/findings";
import { enrichLeadDocument } from "@/lib/enrichment/run";
import { RESEARCH_VERSION, researchIsCurrent } from "@/lib/enrichment/version";
import { EmailDraft, type EmailDraftDocument } from "@/models/EmailDraft";
import { Lead, type LeadDocument } from "@/models/Lead";

export type RecheckResult = { ok: true } | { ok: false; reason: string };

/** Findings that make no claim about what the website lacks. */
const NO_CLAIM = new Set(["no_website"]);

/** The first email this draft belongs to (itself, or the sent one it follows up). */
async function initialDraft(draft: EmailDraftDocument) {
  if (draft.sequenceStep === 0) return { version: draft.version, findingKey: draft.findingKey };
  const initial = await EmailDraft.findOne({
    leadId: draft.leadId,
    sequenceStep: 0,
    status: "sent",
  })
    .sort({ version: -1 })
    .select("version findingKey")
    .lean();
  return { version: initial?.version ?? 1, findingKey: initial?.findingKey };
}

export async function recheckDraftFinding(
  draft: EmailDraftDocument,
  lead: LeadDocument,
): Promise<RecheckResult> {
  if (!lead.website) return { ok: true };
  if (researchIsCurrent(lead)) return { ok: true };

  const initial = await initialDraft(draft);
  // Older drafts didn't store their finding; it was chosen by version then.
  const before = leadFinding(
    { companyName: lead.companyName, city: lead.city, needSignals: lead.needSignals },
    undefined,
    initial.version - 1,
  );
  if (initial.findingKey) before.key = initial.findingKey;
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
  const claim = initial.findingKey ? "the point this email made" : `“${before.observation}”`;
  return {
    ok: false,
    reason: `Withdrawn: a fresh check of their website shows ${claim} isn’t true.`.slice(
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
    if (researchIsCurrent(lead)) continue;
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
          { researchVersion: { $exists: false } },
          { researchVersion: { $lt: RESEARCH_VERSION } },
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
