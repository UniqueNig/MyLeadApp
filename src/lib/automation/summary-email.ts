import { getAppEnv } from "@/lib/env";

export type DailyEmailSummary = {
  searched: number;
  imported: number;
  draftsCreated: number;
  followUpsCreated: number;
  pendingAfter: number;
  approvedWaiting: number;
  replies: number;
  bounces: number;
  failedLeads: number;
  skippedReason?: string;
};

export async function sendDailySummaryEmail(day: string, summary: DailyEmailSummary) {
  let env: ReturnType<typeof getAppEnv>;
  try {
    env = getAppEnv();
  } catch {
    return {
      status: "failed" as const,
      error: "Daily summary settings are invalid. Check the hosted environment values.",
    };
  }
  if (!env.OWNER_NOTIFY_EMAIL || !env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
    return { status: "not_configured" as const };
  }

  const text = [
    `Fieldnote daily outreach summary — ${day}`,
    "",
    `Businesses searched: ${summary.searched}`,
    `New businesses imported: ${summary.imported}`,
    `Initial drafts created: ${summary.draftsCreated}`,
    `Follow-up drafts created: ${summary.followUpsCreated}`,
    `Drafts waiting for your review: ${summary.pendingAfter}`,
    `Approved and waiting for scheduled sending: ${summary.approvedWaiting}`,
    `Replies marked today: ${summary.replies}`,
    `Bounces today: ${summary.bounces}`,
    `Leads needing preparation retry: ${summary.failedLeads}`,
    ...(summary.skippedReason ? ["", `Note: ${summary.skippedReason}`] : []),
    "",
    "Every message still requires your approval before sending.",
  ].join("\n");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `fieldnote-daily-summary-${day}`,
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL,
        to: [env.OWNER_NOTIFY_EMAIL],
        subject: `Fieldnote daily summary — ${day}`,
        text,
      }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!response.ok) {
      return {
        status: "failed" as const,
        error: "Resend could not deliver the daily summary email.",
      };
    }
    return { status: "sent" as const };
  } catch {
    return {
      status: "failed" as const,
      error: "The daily summary email could not reach Resend.",
    };
  }
}
