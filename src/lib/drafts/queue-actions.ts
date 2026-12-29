import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";

import { isOutreachAllowed, outreachBlockedMessage } from "@/lib/compliance/permission";
import { findLeadSuppression } from "@/lib/compliance/suppression";
import { getAppEnv } from "@/lib/env";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { SentEmail } from "@/models/SentEmail";
import { UnsubscribeToken } from "@/models/UnsubscribeToken";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export const editDraftSchema = z
  .object({
    subject: z.string().trim().min(1, "Add a subject line.").max(120),
    body: z.string().trim().min(1, "Add an email body.").max(4000),
  })
  .strict();

export const rejectDraftSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, "Add a short reason for rejecting this draft.")
      .max(500),
  })
  .strict();

export const bulkApproveSchema = z
  .object({ ids: z.array(z.string().min(1)).min(1).max(25) })
  .strict();

function wordCount(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function normalizedAddress(value: string) {
  return value.replace(/\r?\n/g, ", ").replace(/\s+/g, " ").trim();
}

export async function savePendingDraft(
  draftId: string,
  copy: { subject: string; body: string },
) {
  if (!mongoose.isValidObjectId(draftId)) return null;
  return EmailDraft.findOneAndUpdate(
    { _id: draftId, status: "pending" },
    { $set: { subject: copy.subject, body: copy.body, editedByOwner: true } },
    { returnDocument: "after", runValidators: true },
  );
}

export async function rejectPendingDraft(draftId: string, reason: string) {
  if (!mongoose.isValidObjectId(draftId)) return null;
  return EmailDraft.findOneAndUpdate(
    { _id: draftId, status: "pending" },
    { $set: { status: "rejected", rejectedAt: new Date(), rejectionReason: reason } },
    { returnDocument: "after", runValidators: true },
  );
}

function originOf(url: string | undefined) {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

export async function approvePendingDraft(draftId: string) {
  if (!mongoose.isValidObjectId(draftId)) {
    return { ok: false as const, error: "Draft not found." };
  }

  const draft = await EmailDraft.findOne({
    _id: draftId,
    status: "pending",
  });
  if (!draft)
    return { ok: false as const, error: "This draft is no longer waiting for approval." };

  const lead = await Lead.findById(draft.leadId);
  if (!lead)
    return { ok: false as const, error: "The lead for this draft could not be found." };
  if (!lead.email || lead.emailStatus !== "valid") {
    return {
      ok: false as const,
      error: "Verify the current email address before approving.",
    };
  }
  if (!lead.emailSourceUrl || !lead.emailFoundAt) {
    return {
      ok: false as const,
      error: "Add the public source page for this email before approving.",
    };
  }
  // The sender refuses an unsubscribe link that isn't on the live address, so
  // catch it here rather than letting an approved email fail later.
  const liveOrigin = originOf(getAppEnv().APP_BASE_URL);
  const linkOrigin = originOf(
    draft.body.match(/https?:\/\/[^\s<>]+\/unsubscribe\/[A-Za-z0-9_-]{40,50}/i)?.[0],
  );
  if (liveOrigin && linkOrigin !== liveOrigin) {
    return {
      ok: false as const,
      error: `This email’s unsubscribe link points to ${linkOrigin ?? "nothing"}, not ${liveOrigin}. Reject it and draft it again.`,
    };
  }
  const isInitial = draft.sequenceStep === 0;
  const settings = await WorkspaceSettings.findOne({ key: "owner" });
  if (!isOutreachAllowed(lead, settings?.outreachBasis)) {
    return { ok: false as const, error: outreachBlockedMessage(settings?.outreachBasis) };
  }
  const bodyWords = wordCount(draft.body);
  if (isInitial && !(["new", "qualified", "drafted"] as string[]).includes(lead.status)) {
    return {
      ok: false as const,
      error: "This lead has advanced to a status that cannot be approved.",
    };
  }
  if (!isInitial) {
    if (draft.sequenceStep > 2 || !settings?.followUpsEnabled) {
      return { ok: false as const, error: "Follow-up drafts are disabled in Settings." };
    }
    if (lead.status !== "sent") {
      return {
        ok: false as const,
        error: "The initial email must remain active before approving a follow-up.",
      };
    }
    const messages = await SentEmail.find({ leadId: lead._id }).lean();
    if (
      messages.some(
        (message) =>
          message.repliedAt ||
          message.bouncedAt ||
          message.complainedAt ||
          message.unsubscribedAt,
      )
    ) {
      return {
        ok: false as const,
        error: "A reply or delivery stop prevents approving another follow-up.",
      };
    }
    const previousSend = messages.find(
      (message) =>
        message.sequenceStep === draft.sequenceStep - 1 &&
        ["sent", "delivered"].includes(message.status) &&
        Boolean(message.sentAt),
    );
    const initialDraft = await EmailDraft.findOne({
      leadId: lead._id,
      sequenceStep: 0,
      status: "sent",
    }).sort({ version: -1 });
    if (!previousSend || !initialDraft) {
      return {
        ok: false as const,
        error: "The prior step must be confirmed as sent before approval.",
      };
    }
    if (bodyWords < 30 || bodyWords >= wordCount(initialDraft.body) || bodyWords > 110) {
      return {
        ok: false as const,
        error: "Keep a follow-up under 110 words and shorter than the initial email.",
      };
    }
  }
  if (await findLeadSuppression({ email: lead.email, domain: lead.domain })) {
    return {
      ok: false as const,
      error: "This address or business domain is on the suppression list.",
    };
  }

  if (
    !settings?.senderName ||
    !settings.senderRole ||
    !settings.portfolioUrl ||
    !settings.postalAddress
  ) {
    return {
      ok: false as const,
      error: "Complete your sender details in Settings before approving.",
    };
  }
  if (lead.score < settings.scoreThreshold) {
    return {
      ok: false as const,
      error: `This lead is below your configured score threshold of ${settings.scoreThreshold}.`,
    };
  }

  const subjectWords = wordCount(draft.subject);
  const observedText = draft.personalizationNote.split(": ").slice(1).join(": ").trim();
  const observationAnchor = observedText
    .split(/\s+/)
    .slice(0, 5)
    .join(" ")
    .toLocaleLowerCase("en");
  const normalizedBody = draft.body.toLocaleLowerCase("en");
  const unsubscribeMatch = draft.body.match(
    /https?:\/\/[^\s<>]+\/unsubscribe\/([A-Za-z0-9_-]{40,50})/i,
  );
  if (
    subjectWords < 1 ||
    subjectWords >= 8 ||
    /^[A-Z\d\s'’.,:!?-]+$/.test(draft.subject) ||
    /\p{Extended_Pictographic}/u.test(draft.subject)
  ) {
    return {
      ok: false as const,
      error: "Keep the subject specific, plain, and under eight words.",
    };
  }
  if (
    (isInitial && (bodyWords < 60 || bodyWords > 130)) ||
    /<[^>]+>|\*\*|^#{1,6}\s/m.test(draft.body) ||
    !/reply.+no thanks/i.test(draft.body) ||
    (isInitial && (!observationAnchor || !normalizedBody.includes(observationAnchor))) ||
    !unsubscribeMatch ||
    !draft.body.includes(settings.senderName) ||
    !draft.body.includes(settings.senderRole) ||
    !draft.body.includes(settings.portfolioUrl) ||
    !draft.body.includes(normalizedAddress(settings.postalAddress))
  ) {
    return {
      ok: false as const,
      error:
        "Keep the email between 60 and 130 plain-text words, with your current signature, postal address, opt-out line, and unsubscribe link.",
    };
  }

  const unsubscribeHash = createHash("sha256").update(unsubscribeMatch[1]).digest("hex");
  const token = await UnsubscribeToken.findOne({
    tokenHash: unsubscribeHash,
    leadId: lead._id,
    email: lead.email,
    consumedAt: { $exists: false },
  });
  if (!token) {
    return {
      ok: false as const,
      error:
        "The opt-out link no longer matches this lead. Reject this draft, then generate a fresh one for the current email address.",
    };
  }

  const approvedAt = new Date();
  const approvedDraft = await EmailDraft.findOneAndUpdate(
    { _id: draft._id, status: "pending" },
    { $set: { status: "approved", approvedAt } },
    { returnDocument: "after", runValidators: true },
  );
  if (!approvedDraft) {
    return {
      ok: false as const,
      error: "This draft was updated elsewhere. Refresh the queue.",
    };
  }
  if (isInitial) {
    await Lead.updateOne(
      { _id: lead._id, status: { $in: ["new", "qualified", "drafted"] } },
      { $set: { status: "approved" } },
    );
  }
  return { ok: true as const, draft: approvedDraft };
}
