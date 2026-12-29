// Handles replies received through Resend (the `email.received` webhook).
// Outreach emails use a reply-to address on a Resend receiving domain, so a
// prospect's reply lands here: Fieldnote marks the conversation as replied
// (which stops follow-ups) and forwards the reply to the owner's own inbox.

import { renderReplyNotificationHtml } from "@/lib/email/templates";
import type { AppEnv } from "@/lib/env";
import { applyReplyIntent } from "@/lib/replies/opt-out";
import { Lead } from "@/models/Lead";
import { SentEmail } from "@/models/SentEmail";

export type InboundEmailEvent = {
  email_id?: string;
  from?: string;
  to?: string[] | string;
  subject?: string;
};

const REPLY_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const STILL_OPEN_STATUSES = ["new", "qualified", "drafted", "approved", "sent"];

function emailAddress(value?: string) {
  const match =
    value?.match(/<([^<>\s]+@[^<>\s]+)>/) ?? value?.match(/([^\s<>]+@[^\s<>]+)/);
  return match?.[1]?.trim().toLowerCase();
}

function baseSubject(subject?: string) {
  return (subject ?? "")
    .replace(/^\s*((re|fw|fwd|aw)\s*:\s*)+/i, "")
    .trim()
    .toLowerCase();
}

function stripHtml(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Drop the quoted original message so only the prospect's own words remain. */
function newTextOnly(text: string) {
  const lines = text.split(/\r?\n/);
  const cut = lines.findIndex(
    (line) =>
      /^On .+wrote:\s*$/i.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line),
  );
  return (cut >= 0 ? lines.slice(0, cut) : lines)
    .filter((line) => !line.trim().startsWith(">"))
    .join("\n")
    .trim();
}

async function fetchReceivedBody(env: AppEnv, emailId: string) {
  const response = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, {
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not read the received email from Resend.");
  const email = (await response.json()) as { text?: string | null; html?: string | null };
  if (email.text) return email.text;
  if (email.html && !email.html.startsWith("data:")) return stripHtml(email.html);
  return "";
}

async function forwardToOwner(input: {
  env: AppEnv;
  emailId: string;
  fromAddress: string;
  subject: string;
  body: string;
  companyName?: string;
  leadUrl?: string;
}) {
  const { env } = input;
  if (!env.OWNER_NOTIFY_EMAIL || !env.RESEND_FROM_EMAIL) return;
  const heading = input.companyName
    ? `${input.companyName} replied to your outreach.`
    : "A reply arrived at your Fieldnote reply address.";
  const text = [
    heading,
    `From: ${input.fromAddress}`,
    `Subject: ${input.subject || "(no subject)"}`,
    ...(input.leadUrl ? [`Lead in Fieldnote: ${input.leadUrl}`] : []),
    "",
    "Reply to this email to answer them directly.",
    "----------------------------------------",
    "",
    input.body ||
      "(The reply had no readable text. Open it in Resend → Emails → Receiving.)",
  ].join("\n");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `fieldnote-reply-forward-${input.emailId}`,
    },
    body: JSON.stringify({
      from: env.RESEND_FROM_EMAIL,
      to: [env.OWNER_NOTIFY_EMAIL],
      reply_to: input.fromAddress,
      subject:
        `Reply from ${input.companyName ?? input.fromAddress}: ${input.subject || "(no subject)"}`.slice(
          0,
          200,
        ),
      text,
      html: renderReplyNotificationHtml({
        companyName: input.companyName,
        fromAddress: input.fromAddress,
        subject: input.subject,
        body: input.body,
        receivedAt: new Date(),
        leadUrl: input.leadUrl,
      }),
    }),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not forward the reply to the owner.");
}

/**
 * Match an inbound email to the outreach it answers, record the reply, and
 * forward it. Throws on transient failures so the webhook is retried; every
 * step is idempotent.
 */
export async function handleInboundEmail(env: AppEnv, event: InboundEmailEvent) {
  if (!event.email_id || !env.RESEND_API_KEY) return { matched: false };
  const fromAddress = emailAddress(event.from);
  if (!fromAddress) return { matched: false };

  const since = new Date(Date.now() - REPLY_WINDOW_MS);
  // Prefer the address we emailed; fall back to the subject thread, because
  // people often reply from a different mailbox than the published one.
  let sentEmail = await SentEmail.findOne({
    to: fromAddress,
    sentAt: { $gte: since },
  }).sort({ sentAt: -1 });
  if (!sentEmail) {
    const subject = baseSubject(event.subject);
    if (subject) {
      const recent = await SentEmail.find({ sentAt: { $gte: since } })
        .sort({ sentAt: -1 })
        .limit(200)
        .select({ subject: 1 });
      const match = recent.find((item) => baseSubject(item.subject) === subject);
      if (match) sentEmail = await SentEmail.findById(match._id);
    }
  }

  const body = newTextOnly(await fetchReceivedBody(env, event.email_id));
  const lead = sentEmail ? await Lead.findById(sentEmail.leadId) : null;

  if (sentEmail) {
    const now = new Date();
    // Keep the latest reply so the Replies page always shows where things stand.
    await SentEmail.updateOne(
      { _id: sentEmail._id },
      {
        $set: {
          replySnippet: body.slice(0, 4000),
          replyFrom: fromAddress,
          replySubject: (event.subject ?? "").slice(0, 300),
          lastReplyAt: now,
        },
      },
    );
    await SentEmail.updateOne(
      { _id: sentEmail._id, repliedAt: { $exists: false } },
      { $set: { repliedAt: now } },
    );
  }
  if (lead && STILL_OPEN_STATUSES.includes(lead.status)) {
    lead.status = "replied";
    await lead.save();
  }
  // "Remove us from your list" goes straight onto the suppression list.
  if (lead) await applyReplyIntent({ lead, replyText: body, replyFrom: fromAddress });

  const leadUrl =
    lead && env.APP_BASE_URL
      ? new URL(`/leads/${lead._id.toString()}`, env.APP_BASE_URL).toString()
      : undefined;
  await forwardToOwner({
    env,
    emailId: event.email_id,
    fromAddress,
    subject: event.subject ?? "",
    body,
    companyName: lead?.companyName,
    leadUrl,
  });

  return { matched: Boolean(sentEmail) };
}
