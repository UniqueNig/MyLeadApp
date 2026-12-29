import mongoose from "mongoose";

import { businessSuppressionDomain, isLeadSuppressed } from "@/lib/compliance/suppression";
import { issueUnsubscribeToken } from "@/lib/compliance/unsubscribe";
import { getAppEnv } from "@/lib/env";
import {
  draftBriefFromLead,
  finalizeEmailDraftCopy,
  finalizeFollowUpDraftCopy,
  generateEmailDraftCopy,
  generateFollowUpDraftCopy,
} from "@/lib/drafts/generate";
import { isDuplicateKeyError } from "@/lib/leads/errors";
import { escapeRegex } from "@/lib/leads/normalize";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { Niche } from "@/models/Niche";
import { UnsubscribeToken } from "@/models/UnsubscribeToken";
import { SentEmail } from "@/models/SentEmail";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export type DraftRuleCode =
  | "not_found"
  | "already_active"
  | "no_email"
  | "email_not_valid"
  | "no_email_source"
  | "suppressed"
  | "not_eligible_status"
  | "setup_needed"
  | "below_score"
  | "no_research"
  | "same_inbox"
  | "other";

/** Reasons the app gives when it withdraws a draft itself (not the owner). */
export const SYSTEM_REJECTION = /^(Withdrawn|Replaced with|They asked)/;

export class DraftRuleError extends Error {
  status: number;
  code: DraftRuleCode;

  constructor(message: string, status = 400, code: DraftRuleCode = "other") {
    super(message);
    this.name = "DraftRuleError";
    this.status = status;
    this.code = code;
  }
}

export async function createInitialDraftForLead(leadId: string, baseUrl: string) {
  if (!mongoose.isValidObjectId(leadId)) {
    throw new DraftRuleError("Lead not found.", 404);
  }

  const lead = await Lead.findById(leadId);
  if (!lead) throw new DraftRuleError("Lead not found.", 404);

  const activeDraft = await EmailDraft.findOne({
    leadId: lead._id,
    sequenceStep: 0,
    status: { $in: ["pending", "approved", "scheduled", "sent"] },
  }).sort({ version: -1 });
  if (activeDraft) {
    if (activeDraft.status === "pending") {
      return { draft: activeDraft, alreadyExists: true };
    }
    throw new DraftRuleError(
      "This lead already has an active initial email.",
      409,
      "already_active",
    );
  }

  if (!lead.email) {
    throw new DraftRuleError("Add a published business email first.", 400, "no_email");
  }
  if (lead.emailStatus !== "valid") {
    throw new DraftRuleError(
      "Run the email checks and confirm the address is valid.",
      400,
      "email_not_valid",
    );
  }
  if (!lead.emailSourceUrl || !lead.emailFoundAt) {
    throw new DraftRuleError(
      "Add or discover the public page where this email appears before drafting.",
      400,
      "no_email_source",
    );
  }
  if (await isLeadSuppressed({ email: lead.email, domain: lead.domain })) {
    throw new DraftRuleError(
      "This address or business domain is on the suppression list.",
      409,
      "suppressed",
    );
  }
  if (!["new", "qualified", "drafted"].includes(lead.status)) {
    throw new DraftRuleError(
      "This lead has already advanced beyond initial outreach.",
      409,
      "not_eligible_status",
    );
  }

  const settings = await WorkspaceSettings.findOne({ key: "owner" });
  if (!settings) {
    throw new DraftRuleError(
      "Complete your sender profile in Settings before drafting.",
      400,
      "setup_needed",
    );
  }
  if (
    !settings.senderName ||
    !settings.senderRole ||
    !settings.portfolioUrl ||
    !settings.offerDescription ||
    !settings.postalAddress
  ) {
    throw new DraftRuleError(
      "Complete your sender identity, offer, portfolio, and postal address in Settings.",
      400,
      "setup_needed",
    );
  }
  if (lead.score < settings.scoreThreshold) {
    throw new DraftRuleError(
      `This lead is below your configured score threshold of ${settings.scoreThreshold}.`,
      400,
      "below_score",
    );
  }
  // Without a specific, checked finding the email can only be generic, and
  // generic cold emails get ignored or annoy people. Skip the lead instead.
  if (!lead.needSignals.some((signal) => signal.value && signal.evidence?.trim())) {
    throw new DraftRuleError(
      "Nothing specific to point out on this business's website yet, so no email was drafted. Run website research again or skip it.",
      400,
      "no_research",
    );
  }

  // Their email is on their own domain, which usually means a website lives
  // there too (a hotel's bar using the hotel's address), so "no website" may
  // be wrong. Better to send nothing than tell them something untrue.
  const emailDomain = businessSuppressionDomain({ email: lead.email });
  const onlyFinding = lead.needSignals.filter((signal) => signal.value && signal.evidence?.trim());
  if (!lead.website && emailDomain && onlyFinding.every((signal) => signal.key === "no_website")) {
    throw new DraftRuleError(
      `Their email is on ${emailDomain}, so they probably have a website there. Add it as their website and run research again.`,
      400,
      "no_research",
    );
  }

  // One business, one email: outlets that share an inbox (a hotel's
  // restaurants, a chain's branches) shouldn't each get a separate note.
  const sameInbox = await Lead.find({
    _id: { $ne: lead._id },
    $or: [
      { email: lead.email },
      ...(emailDomain ? [{ email: new RegExp(`@${escapeRegex(emailDomain)}$`, "i") }] : []),
    ],
  })
    .select("_id")
    .limit(50)
    .lean();
  if (
    sameInbox.length &&
    (await EmailDraft.exists({
      leadId: { $in: sameInbox.map((other) => other._id) },
      sequenceStep: 0,
      status: { $in: ["pending", "approved", "scheduled", "sent"] },
    }))
  ) {
    throw new DraftRuleError(
      "Another lead with the same email address or business domain already has an email, so this one was skipped.",
      409,
      "same_inbox",
    );
  }

  const niche = lead.niche
    ? await Niche.findOne({
        name: new RegExp(`^${escapeRegex(lead.niche)}$`, "i"),
        active: true,
      })
    : null;
  if (!niche?.pitchAngles.length) {
    throw new DraftRuleError(
      "Choose an active niche with at least one pitch angle.",
      400,
      "setup_needed",
    );
  }

  const lastDraft = await EmailDraft.findOne({ leadId: lead._id, sequenceStep: 0 }).sort({
    version: -1,
  });
  const version = (lastDraft?.version ?? 0) + 1;
  const pitchAngle = niche.pitchAngles[(version - 1) % niche.pitchAngles.length];
  // Each time the owner turns a draft down, the next one leads with the next
  // finding. Drafts the app withdrew itself (a re-check, a rebuild, a removal
  // request) don't count, so those leads keep their strongest point.
  const ownerRejections = await EmailDraft.countDocuments({
    leadId: lead._id,
    sequenceStep: 0,
    status: "rejected",
    rejectionReason: { $not: SYSTEM_REJECTION },
  });
  const brief = draftBriefFromLead({
    companyName: lead.companyName,
    contactName: lead.contactName,
    niche: niche.name,
    city: lead.city,
    country: lead.country,
    address: lead.address,
    needSignals: lead.needSignals,
    websiteSnapshot: lead.websiteSnapshot,
    siteHighlights: lead.siteHighlights,
    sender: settings,
    pitchAngle,
    pitchAngles: niche.pitchAngles,
    variant: ownerRejections,
  });
  const env = getAppEnv();
  const copyCore = await generateEmailDraftCopy(brief, env);
  const unsubscribe = await issueUnsubscribeToken(
    lead,
    baseUrl || env.APP_BASE_URL || "http://localhost:3000",
  );

  let draftCreated = false;
  try {
    const copy = finalizeEmailDraftCopy(copyCore, brief, unsubscribe.url);
    const draft = await EmailDraft.create({
      leadId: lead._id,
      sequenceStep: 0,
      version,
      subject: copy.subject,
      body: copy.body,
      personalizationNote: copy.personalizationNote,
      findingKey: brief.finding.key,
      model: copy.model,
      status: "pending",
      editedByOwner: false,
      generatedAt: new Date(),
    });
    draftCreated = true;
    lead.status = "drafted";
    await lead.save();
    return { draft, alreadyExists: false };
  } catch (error) {
    if (!draftCreated) await UnsubscribeToken.deleteOne({ _id: unsubscribe.tokenId });
    if (isDuplicateKeyError(error)) {
      const concurrentlyCreated = await EmailDraft.findOne({
        leadId: lead._id,
        sequenceStep: 0,
        status: { $in: ["pending", "approved", "scheduled", "sent"] },
      }).sort({ version: -1 });
      if (concurrentlyCreated?.status === "pending") {
        return { draft: concurrentlyCreated, alreadyExists: true };
      }
      throw new DraftRuleError("This lead already has an active initial email.", 409);
    }
    throw error;
  }
}

export async function createFollowUpDraftForLead(
  leadId: string,
  sequenceStep: 1 | 2,
  baseUrl: string,
) {
  if (!mongoose.isValidObjectId(leadId)) throw new DraftRuleError("Lead not found.", 404);

  const lead = await Lead.findById(leadId);
  if (!lead) throw new DraftRuleError("Lead not found.", 404);
  const settings = await WorkspaceSettings.findOne({ key: "owner" });
  if (!settings?.followUpsEnabled) {
    throw new DraftRuleError("Follow-up drafts are disabled in Settings.", 409);
  }
  if (lead.status !== "sent" || !lead.email || lead.emailStatus !== "valid") {
    throw new DraftRuleError(
      "Only a lead with a successfully sent initial email can receive a follow-up.",
      409,
    );
  }
  if (!lead.emailSourceUrl || !lead.emailFoundAt) {
    throw new DraftRuleError(
      "The current email must still have a public source page.",
      409,
    );
  }
  if (await isLeadSuppressed({ email: lead.email, domain: lead.domain })) {
    throw new DraftRuleError(
      "This address or business domain is on the suppression list.",
      409,
    );
  }

  const [priorMessages, initialSend, initialDraft] = await Promise.all([
    SentEmail.find({ leadId: lead._id }).sort({ sequenceStep: 1 }).lean(),
    SentEmail.findOne({
      leadId: lead._id,
      sequenceStep: 0,
      status: { $in: ["sent", "delivered"] },
      sentAt: { $exists: true },
    }).sort({ sentAt: 1 }),
    EmailDraft.findOne({ leadId: lead._id, sequenceStep: 0, status: "sent" }).sort({
      version: -1,
    }),
  ]);
  if (!initialSend || !initialDraft) {
    throw new DraftRuleError("The initial email has not been confirmed as sent.", 409);
  }
  if (
    priorMessages.some(
      (message) =>
        message.repliedAt ||
        message.bouncedAt ||
        message.complainedAt ||
        message.unsubscribedAt,
    )
  ) {
    throw new DraftRuleError(
      "A reply or delivery stop has closed this follow-up sequence.",
      409,
    );
  }
  if (sequenceStep === 2) {
    const priorFollowUp = priorMessages.find(
      (message) =>
        message.sequenceStep === 1 && ["sent", "delivered"].includes(message.status),
    );
    if (!priorFollowUp?.sentAt) {
      throw new DraftRuleError(
        "The first follow-up must be sent before drafting the second.",
        409,
      );
    }
  }
  if (await EmailDraft.exists({ leadId: lead._id, sequenceStep })) {
    throw new DraftRuleError("A draft for this follow-up step already exists.", 409);
  }

  const unsubscribe = await issueUnsubscribeToken(
    lead,
    baseUrl || getAppEnv().APP_BASE_URL || "http://localhost:3000",
  );
  let draftCreated = false;
  try {
    const copyCore = await generateFollowUpDraftCopy(
      {
        companyName: lead.companyName,
        contactName: lead.contactName,
        sequenceStep,
        initialSubject: initialDraft.subject,
        initialObservation: initialDraft.personalizationNote,
      },
      getAppEnv(),
    );
    const initialWordCount = initialDraft.body.trim().split(/\s+/).filter(Boolean).length;
    const copy = finalizeFollowUpDraftCopy(
      copyCore,
      settings,
      unsubscribe.url,
      initialWordCount,
    );
    const draft = await EmailDraft.create({
      leadId: lead._id,
      sequenceStep,
      version: 1,
      subject: copy.subject,
      body: copy.body,
      personalizationNote: copy.personalizationNote,
      model: copy.model,
      status: "pending",
      editedByOwner: false,
      generatedAt: new Date(),
    });
    draftCreated = true;
    return { draft, alreadyExists: false };
  } catch (error) {
    if (!draftCreated) await UnsubscribeToken.deleteOne({ _id: unsubscribe.tokenId });
    if (isDuplicateKeyError(error)) {
      throw new DraftRuleError("A draft for this follow-up step already exists.", 409);
    }
    throw error;
  }
}
