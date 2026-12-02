import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

import {
  ApprovalQueue,
  type ApprovalQueueItem,
} from "@/components/drafts/approval-queue";
import { noDraftReasonEntries } from "@/lib/automation/outcomes";
import { isOutreachAllowed } from "@/lib/compliance/permission";
import { connectToDatabase } from "@/lib/db";
import { serializeEmailDraft } from "@/lib/drafts/serialize";
import { dailyWarmupLimit, localDayRange } from "@/lib/sending/time";
import { DailyAutomationState } from "@/models/DailyAutomationState";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { SendingState } from "@/models/SendingState";
import { SentEmail } from "@/models/SentEmail";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export const metadata: Metadata = { title: "Approval queue" };

export default async function ApprovalQueuePage() {
  await connection();
  await connectToDatabase();

  const drafts = await EmailDraft.find({ status: "pending" })
    .sort({ createdAt: 1 })
    .limit(25);
  const leadIds = drafts.map((draft) => draft.leadId);
  const leads = await Lead.find({ _id: { $in: leadIds } });
  const leadById = new Map(leads.map((lead) => [lead._id.toString(), lead]));
  const outreachRules = await WorkspaceSettings.findOne({ key: "owner" })
    .select("outreachBasis")
    .lean();
  const items: ApprovalQueueItem[] = drafts.flatMap((draft) => {
    const lead = leadById.get(draft.leadId.toString());
    if (!lead) return [];
    return [
      {
        draft: serializeEmailDraft(draft),
        lead: {
          _id: lead._id.toString(),
          companyName: lead.companyName,
          contactName: lead.contactName ?? "",
          email: lead.email ?? "",
          website: lead.website ?? "",
          city: lead.city ?? "",
          country: lead.country ?? "",
          niche: lead.niche ?? "",
          score: lead.score,
          hasPermission: isOutreachAllowed(lead, outreachRules?.outreachBasis),
          needSignals: lead.needSignals.map((signal) => ({
            key: signal.key,
            value: signal.value,
            evidence: signal.evidence ?? "",
          })),
        },
      },
    ];
  });
  const approvedWaiting = await EmailDraft.countDocuments({
    status: { $in: ["approved", "scheduled"] },
  });
  const totalPending = await EmailDraft.countDocuments({ status: "pending" });
  const [settings, sendingState] = await Promise.all([
    WorkspaceSettings.findOne({ key: "owner" }).lean(),
    SendingState.findOne({ key: "owner" }).lean(),
  ]);
  const now = new Date();
  const day = localDayRange(now, settings?.timeZone ?? "Africa/Lagos");
  const sentToday = await SentEmail.countDocuments({
    sentAt: { $gte: day.start, $lt: day.end },
  });
  const dailyLimit = settings
    ? dailyWarmupLimit(now, sendingState?.firstSentAt, settings.dailyCap)
    : 0;
  const automationState = await DailyAutomationState.findOne({ key: "daily" }).lean();
  const lastAutomation = automationState?.lastRunAt
    ? {
        lastRunAt: automationState.lastRunAt.toISOString(),
        outcome: automationState.lastOutcome ?? "completed",
        error: automationState.lastError ?? "",
        summary: automationState.lastSummary
          ? {
              searched: automationState.lastSummary.searched,
              imported: automationState.lastSummary.imported,
              enriched: automationState.lastSummary.enriched,
              verified: automationState.lastSummary.verified,
              draftsCreated: automationState.lastSummary.draftsCreated,
              followUpsCreated: automationState.lastSummary.followUpsCreated ?? 0,
              failedLeads: automationState.lastSummary.failedLeads,
              noDraftReasons: noDraftReasonEntries(
                automationState.lastSummary.noDraftReasons,
              ).map(({ label, count }) => ({ label, count })),
              skippedReason: automationState.lastSummary.skippedReason,
            }
          : null,
      }
    : null;

  return (
    <div className="page-stack approval-page">
      <div className="page-heading approval-page-heading">
        <div>
          <p className="eyebrow">YOUR REVIEW DESK</p>
          <h1>
            Approval queue<span className="heading-period">.</span>
          </h1>
          <p>
            Review each initial email or follow-up, edit it if needed, then choose what
            may move forward.
          </p>
        </div>
        <Link className="button-secondary" href="/search">
          Find leads <span aria-hidden="true">→</span>
        </Link>
      </div>

      <div className="queue-safety-note">
        <span aria-hidden="true">✓</span>
        <p>Approval records your decision. No email is sent from this screen.</p>
      </div>
      <ApprovalQueue
        initialItems={items}
        initialApprovedWaiting={approvedWaiting}
        initialTotalPending={totalPending}
        initialSentToday={sentToday}
        dailyLimit={dailyLimit}
        lastAutomation={lastAutomation}
      />
    </div>
  );
}
