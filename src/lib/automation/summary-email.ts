import {
  noDraftReasonEntries,
  type NoDraftReasonCounts,
} from "@/lib/automation/outcomes";
import { getAppEnv } from "@/lib/env";

export type DailyEmailSummary = {
  targets?: string[];
  noDraftReasons?: NoDraftReasonCounts;
  searched: number;
  imported: number;
  draftsCreated: number;
  followUpsCreated: number;
  pendingAfter: number;
  approvedWaiting: number;
  whatsappReady?: number;
  replies: number;
  bounces: number;
  failedLeads: number;
  removedLeads?: number;
  skippedReason?: string;
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function queueUrl(baseUrl?: string) {
  if (!baseUrl) return undefined;
  try {
    return new URL("/queue", baseUrl).toString();
  } catch {
    return undefined;
  }
}

function metricCard(label: string, value: number, detail: string) {
  return `<td class="metric-cell" width="33.33%" valign="top" style="padding:5px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#192420;border:1px solid #2b3a33;border-radius:12px;">
      <tr><td style="padding:15px 14px 14px;">
        <div style="font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;color:#aab9b1;font-size:11px;line-height:16px;">${label}</div>
        <div style="font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;color:#f0f5f2;font-size:26px;font-weight:700;line-height:32px;padding-top:5px;">${value}</div>
        <div style="font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;color:#80c2a7;font-size:11px;line-height:16px;padding-top:3px;">${detail}</div>
      </td></tr>
    </table>
  </td>`;
}

function detailRow(label: string, value: number, final = false) {
  const border = final ? "" : "border-bottom:1px solid #2b3a33;";
  return `<tr>
    <td style="padding:11px 0;${border}font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;color:#c7d2cc;font-size:13px;line-height:19px;">${label}</td>
    <td align="right" style="padding:11px 0;${border}font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;color:#f0f5f2;font-size:13px;font-weight:700;line-height:19px;">${value}</td>
  </tr>`;
}

function buildSummaryHtml(day: string, summary: DailyEmailSummary, appBaseUrl?: string) {
  const reviewUrl = queueUrl(appBaseUrl);
  const dayLabel = escapeHtml(day);
  const note = summary.skippedReason
    ? `<tr><td style="padding:0 26px 18px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#20392e;border:1px solid #365a49;border-radius:12px;">
          <tr><td style="padding:14px 16px;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;color:#d8eee3;font-size:13px;line-height:20px;"><strong style="color:#9bd5b8;">Today's note</strong><br>${escapeHtml(summary.skippedReason)}</td></tr>
        </table>
      </td></tr>`
    : "";
  const reasons = noDraftReasonEntries(summary.noDraftReasons);
  const reasonSection = reasons.length
    ? `<tr><td class="email-gutter" style="padding:0 26px 21px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#192420;border:1px solid #2b3a33;border-radius:12px;">
          <tr><td style="padding:15px 16px 5px;">
            <div style="color:#80c2a7;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.2px;line-height:15px;">WHY SOME LEADS HAD NO DRAFT</div>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:3px;">
              ${reasons
                .map((entry, index) =>
                  detailRow(
                    escapeHtml(entry.label),
                    entry.count,
                    index === reasons.length - 1,
                  ),
                )
                .join("")}
            </table>
          </td></tr>
        </table>
      </td></tr>`
    : "";
  const placesSection = summary.targets?.length
    ? `<tr><td class="email-gutter" style="padding:0 26px 21px;">
        <div style="color:#80c2a7;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.2px;line-height:15px;">WHERE IT SEARCHED</div>
        <p style="margin:6px 0 0;color:#c7d2cc;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:13px;line-height:21px;">${summary.targets.map(escapeHtml).join("<br>")}</p>
      </td></tr>`
    : "";
  const action = reviewUrl
    ? `<tr><td align="center" style="padding:0 26px 25px;">
        <a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#28634f;border:1px solid #43866c;border-radius:10px;color:#ffffff;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:14px;font-weight:700;line-height:20px;padding:13px 20px;text-decoration:none;">Open your review queue&nbsp; &rarr;</a>
      </td></tr>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="dark">
    <title>Fieldnote daily summary</title>
    <style>
      @media screen and (max-width:600px) {
        .email-shell { width:100% !important; }
        .email-gutter { padding-left:14px !important; padding-right:14px !important; }
        .metric-cell { display:block !important; width:100% !important; }
        .metric-cell table { margin-bottom:7px !important; }
      }
    </style>
  </head>
  <body style="margin:0;background:#101815;color:#f0f5f2;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Your Fieldnote outreach activity for ${dayLabel} is ready to review.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#101815;padding:30px 12px;">
      <tr><td align="center">
        <table class="email-shell" role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:600px;max-width:600px;background:#121b18;border:1px solid #2b3a33;border-radius:18px;overflow:hidden;">
          <tr><td class="email-gutter" style="padding:23px 26px 20px;border-bottom:1px solid #2b3a33;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
              <td valign="middle">
                <table role="presentation" cellspacing="0" cellpadding="0"><tr>
                  <td width="30" height="30" align="center" valign="middle" style="width:30px;height:30px;background:#e4f0e8;border-radius:9px;color:#347b5e;font-family:Arial,sans-serif;font-size:14px;font-weight:700;letter-spacing:-2px;">|||</td>
                  <td style="padding-left:9px;color:#f0f5f2;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:18px;font-weight:700;letter-spacing:-.5px;">fieldnote</td>
                </tr></table>
              </td>
              <td align="right" valign="middle" style="color:#80c2a7;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.3px;">DAILY WORKSPACE NOTE</td>
            </tr></table>
          </td></tr>
          <tr><td class="email-gutter" style="padding:27px 26px 20px;">
            <div style="color:#80c2a7;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:1.5px;line-height:16px;">YOUR OUTREACH, AT A GLANCE</div>
            <h1 style="margin:7px 0 5px;color:#f0f5f2;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:26px;font-weight:700;letter-spacing:-.7px;line-height:32px;">A thoughtful day of outreach.</h1>
            <p style="margin:0;color:#aab9b1;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:13px;line-height:20px;">Daily summary&nbsp; <span style="color:#d1ddd6;">${dayLabel}</span></p>
          </td></tr>
          <tr><td class="email-gutter" style="padding:0 21px 16px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
              ${metricCard("Businesses searched", summary.searched, "public listings checked")}
              ${metricCard("New leads", summary.imported, "added to your workspace")}
              ${metricCard("Drafts prepared", summary.draftsCreated + summary.followUpsCreated, "waiting for your say-so")}
            </tr></table>
          </td></tr>
          <tr><td class="email-gutter" style="padding:0 26px 21px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#192420;border:1px solid #2b3a33;border-radius:12px;">
              <tr><td style="padding:15px 16px 5px;">
                <div style="color:#80c2a7;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.2px;line-height:15px;">PIPELINE DETAILS</div>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:3px;">
                  ${detailRow("Initial drafts created", summary.draftsCreated)}
                  ${detailRow("Follow-up drafts created", summary.followUpsCreated)}
                  ${detailRow("Drafts waiting for review", summary.pendingAfter)}
                  ${detailRow("Approved and awaiting scheduled sending", summary.approvedWaiting)}
                  ${detailRow("Businesses to message on WhatsApp", summary.whatsappReady ?? 0)}
                  ${detailRow("Replies marked today", summary.replies)}
                  ${detailRow("Bounces today", summary.bounces)}
                  ${detailRow("Leads needing preparation retry", summary.failedLeads)}
                  ${detailRow("Unreachable leads removed", summary.removedLeads ?? 0, true)}
                </table>
              </td></tr>
            </table>
          </td></tr>
          ${placesSection}
          ${reasonSection}
          ${note}
          ${action}
          <tr><td class="email-gutter" style="padding:17px 26px 21px;border-top:1px solid #2b3a33;">
            <p style="margin:0;color:#9bd5b8;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:12px;font-weight:600;line-height:19px;">Nothing sends without your approval.</p>
            <p style="margin:5px 0 0;color:#83938b;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:11px;line-height:17px;">Thoughtful outreach, one introduction at a time.</p>
          </td></tr>
        </table>
        <p style="margin:14px 0 0;color:#73837b;font-family:'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif;font-size:10px;line-height:16px;">A private workspace update from Fieldnote.</p>
      </td></tr>
    </table>
  </body>
</html>`;
}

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
    `Businesses to message on WhatsApp: ${summary.whatsappReady ?? 0}`,
    `Replies marked today: ${summary.replies}`,
    `Bounces today: ${summary.bounces}`,
    `Leads needing preparation retry: ${summary.failedLeads}`,
    `Unreachable leads removed: ${summary.removedLeads ?? 0}`,
    ...(summary.targets?.length
      ? ["", "Where it searched:", ...summary.targets.map((target) => `- ${target}`)]
      : []),
    ...(() => {
      const reasons = noDraftReasonEntries(summary.noDraftReasons);
      return reasons.length
        ? [
            "",
            "Why some leads had no draft:",
            ...reasons.map((entry) => `- ${entry.label}: ${entry.count}`),
          ]
        : [];
    })(),
    ...(summary.skippedReason ? ["", `Note: ${summary.skippedReason}`] : []),
    "",
    "Every message still requires your approval before sending.",
  ].join("\n");
  const html = buildSummaryHtml(day, summary, env.APP_BASE_URL);

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `fieldnote-daily-summary-${day}-html-v1`,
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL,
        to: [env.OWNER_NOTIFY_EMAIL],
        subject: `Fieldnote daily summary — ${day}`,
        text,
        html,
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
