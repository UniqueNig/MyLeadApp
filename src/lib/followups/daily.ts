import { createFollowUpDraftForLead } from "@/lib/drafts/create";
import { addBusinessDays } from "@/lib/sending/time";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { SentEmail } from "@/models/SentEmail";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

const MAX_INITIAL_SENDS_TO_SCAN = 200;

export async function queueDueFollowUps(baseUrl: string, availableSlots: number) {
  const settings = await WorkspaceSettings.findOne({ key: "owner" });
  if (!settings?.followUpsEnabled || availableSlots <= 0) return 0;

  const initialSends = await SentEmail.find({
    sequenceStep: 0,
    status: { $in: ["sent", "delivered"] },
    sentAt: { $exists: true },
  })
    .sort({ sentAt: 1 })
    .limit(MAX_INITIAL_SENDS_TO_SCAN)
    .lean();

  let created = 0;
  const visitedLeads = new Set<string>();
  const now = new Date();
  for (const initialSend of initialSends) {
    if (created >= availableSlots) break;
    const leadId = initialSend.leadId.toString();
    if (visitedLeads.has(leadId) || !initialSend.sentAt) continue;
    visitedLeads.add(leadId);

    const lead = await Lead.findById(initialSend.leadId).lean();
    if (!lead || lead.status !== "sent" || !lead.email || lead.emailStatus !== "valid")
      continue;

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
      continue;
    }

    const firstStep = messages.find((message) => message.sequenceStep === 1);
    let sequenceStep: 1 | 2;
    let dueAt: Date;
    if (!firstStep) {
      sequenceStep = 1;
      dueAt = addBusinessDays(initialSend.sentAt, 4, settings.timeZone);
    } else {
      if (!firstStep.sentAt || !["sent", "delivered"].includes(firstStep.status))
        continue;
      if (await EmailDraft.exists({ leadId: lead._id, sequenceStep: 2 })) continue;
      const initialDue = addBusinessDays(initialSend.sentAt, 9, settings.timeZone);
      const spacingDue = addBusinessDays(firstStep.sentAt, 1, settings.timeZone);
      sequenceStep = 2;
      dueAt = initialDue > spacingDue ? initialDue : spacingDue;
    }
    if (now < dueAt) continue;

    try {
      const result = await createFollowUpDraftForLead(leadId, sequenceStep, baseUrl);
      if (!result.alreadyExists) created += 1;
    } catch {
      // A stopped, stale, or concurrently processed lead should not halt the daily run.
    }
  }
  return created;
}
