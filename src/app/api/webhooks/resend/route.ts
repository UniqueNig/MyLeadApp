import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import {
  addSuppression,
  applySuppressionToMatchingLeads,
} from "@/lib/compliance/suppression";
import { connectToDatabase } from "@/lib/db";
import { getAppEnv } from "@/lib/env";
import { checkEndpointRateLimit } from "@/lib/security/rate-limit";
import { readLimitedBody } from "@/lib/security/read-limited-body";
import { pauseSending, checkSendingHealth } from "@/lib/sending/state";
import { verifyResendWebhookSignature } from "@/lib/sending/webhook";
import { handleInboundEmail, type InboundEmailEvent } from "@/lib/replies/inbound";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { SentEmail } from "@/models/SentEmail";
import { WebhookEvent } from "@/models/WebhookEvent";

type ResendTags = Record<string, string> | { name: string; value: string }[];
type ResendEvent = {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    id?: string;
    to?: string | string[];
    from?: string;
    subject?: string;
    tags?: ResendTags;
  };
};

function draftTag(tags?: ResendTags) {
  if (Array.isArray(tags))
    return tags.find((tag) => tag.name === "fieldnote_draft")?.value;
  if (tags && typeof tags === "object")
    return (tags as Record<string, string>).fieldnote_draft;
  return undefined;
}

function eventDate(value?: string) {
  const parsed = value ? new Date(value) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export async function POST(request: NextRequest) {
  let env: ReturnType<typeof getAppEnv>;
  try {
    env = getAppEnv();
  } catch {
    return NextResponse.json(
      { error: "Webhook processing is not configured correctly." },
      { status: 503 },
    );
  }
  if (!env.RESEND_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }
  const lengthHeader = request.headers.get("content-length");
  const length = lengthHeader ? Number(lengthHeader) : 0;
  if (Number.isFinite(length) && length > 1_000_000)
    return NextResponse.json({ error: "Payload is too large." }, { status: 413 });

  try {
    const rateLimit = await checkEndpointRateLimit(request, {
      scope: "resend-webhook",
      limit: 300,
      windowMs: 60_000,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many webhook requests." },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
        },
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Webhook processing is temporarily unavailable." },
      { status: 503 },
    );
  }

  const body = await readLimitedBody(request, 1_000_000);
  if (!body.ok) {
    return NextResponse.json(
      {
        error:
          body.reason === "too_large"
            ? "Payload is too large."
            : "Invalid webhook payload.",
      },
      { status: body.reason === "too_large" ? 413 : 400 },
    );
  }
  const rawBody = body.text;
  const eventId = request.headers.get("svix-id");
  if (
    !verifyResendWebhookSignature({
      secret: env.RESEND_WEBHOOK_SECRET,
      id: eventId,
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
      rawBody,
    })
  ) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let event: ResendEvent;
  try {
    event = JSON.parse(rawBody) as ResendEvent;
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
  if (!eventId || !event.type || !event.data || typeof event.data !== "object") {
    return NextResponse.json({ error: "Incomplete webhook payload." }, { status: 400 });
  }

  try {
    await connectToDatabase();
    await WebhookEvent.updateOne(
      { eventId },
      { $setOnInsert: { eventId, type: event.type, receivedAt: new Date() } },
      { upsert: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if ((error as { code?: number })?.code !== 11000) throw error;
  }

  const lockId = randomUUID();
  const now = new Date();
  const claimed = await WebhookEvent.findOneAndUpdate(
    {
      eventId,
      processedAt: { $exists: false },
      $or: [{ lockUntil: { $exists: false } }, { lockUntil: { $lte: now } }],
    },
    { $set: { lockId, lockUntil: new Date(now.getTime() + 2 * 60_000) } },
    { returnDocument: "after" },
  );
  if (!claimed) {
    const processed = await WebhookEvent.exists({
      eventId,
      processedAt: { $exists: true },
    });
    return processed
      ? NextResponse.json({ received: true, duplicate: true })
      : NextResponse.json(
          { error: "Webhook event is being processed; retry shortly." },
          { status: 503 },
        );
  }

  try {
    const type = event.type;
    const data = event.data;
    const resendId = data.email_id || data.id;
    const taggedDraftId = draftTag(data.tags);
    if (type === "email.received") {
      // A reply to an outreach email (or any mail to the receiving address).
      await handleInboundEmail(env, data as InboundEmailEvent);
    }
    const applicable = [
      "email.sent",
      "email.delivered",
      "email.bounced",
      "email.complained",
      "email.failed",
    ];
    if (applicable.includes(type)) {
      const clauses = [
        ...(resendId ? [{ resendId }] : []),
        ...(taggedDraftId ? [{ draftId: taggedDraftId }] : []),
      ];
      const sentEmail = clauses.length ? await SentEmail.findOne({ $or: clauses }) : null;
      if (!sentEmail) {
        throw new Error("No matching approved send was found yet.");
      }
      const occurredAt = eventDate(event.created_at);
      if (resendId && !sentEmail.resendId) sentEmail.resendId = resendId;

      if (type === "email.sent") {
        await SentEmail.updateOne(
          { _id: sentEmail._id, status: { $in: ["sending", "retrying"] } },
          {
            $set: {
              status: "sent",
              sentAt: occurredAt,
              ...(resendId ? { resendId } : {}),
            },
          },
        );
        await EmailDraft.updateOne(
          { _id: sentEmail.draftId, status: { $in: ["approved", "scheduled"] } },
          { $set: { status: "sent" } },
        );
        if (sentEmail.sequenceStep === 0) {
          await Lead.updateOne(
            { _id: sentEmail.leadId, status: "approved" },
            { $set: { status: "sent" } },
          );
        }
      } else if (type === "email.delivered") {
        await SentEmail.updateOne(
          {
            _id: sentEmail._id,
            status: { $in: ["sending", "retrying", "sent", "delivered"] },
          },
          {
            $set: {
              status: "delivered",
              sentAt: sentEmail.sentAt ?? occurredAt,
              deliveredAt: occurredAt,
              ...(resendId ? { resendId } : {}),
            },
          },
        );
        await EmailDraft.updateOne(
          { _id: sentEmail.draftId, status: { $in: ["approved", "scheduled"] } },
          { $set: { status: "sent" } },
        );
        if (sentEmail.sequenceStep === 0) {
          await Lead.updateOne(
            { _id: sentEmail.leadId, status: "approved" },
            { $set: { status: "sent" } },
          );
        }
      } else if (type === "email.bounced" || type === "email.complained") {
        const complained = type === "email.complained";
        const reason = complained ? "complaint" : "bounce";
        await SentEmail.updateOne(
          { _id: sentEmail._id, status: { $ne: "complained" } },
          {
            $set: {
              status: complained ? "complained" : "bounced",
              sentAt: sentEmail.sentAt ?? occurredAt,
              ...(complained ? { complainedAt: occurredAt } : { bouncedAt: occurredAt }),
              ...(resendId ? { resendId } : {}),
            },
          },
        );
        await addSuppression({
          type: "email",
          value: sentEmail.to,
          reason,
          leadId: sentEmail.leadId.toString(),
        });
        await applySuppressionToMatchingLeads({
          type: "email",
          value: sentEmail.to,
          reason,
        });
        if (complained) {
          await pauseSending(
            "complaint",
            "A recipient complaint needs owner review before sending can resume.",
          );
        } else {
          const health = await checkSendingHealth();
          if (!health.safe && health.reason === "bounce_rate") {
            await pauseSending(
              "bounce_rate",
              "The most recent sends exceeded the 4% bounce threshold.",
            );
          }
        }
      } else {
        await SentEmail.updateOne(
          { _id: sentEmail._id, status: { $in: ["sending", "retrying", "sent"] } },
          {
            $set: {
              status: "failed",
              sentAt: sentEmail.sentAt ?? occurredAt,
              error: "Resend reported that this email could not be sent.",
              ...(resendId ? { resendId } : {}),
            },
            $unset: { nextAttemptAt: 1 },
          },
        );
        await EmailDraft.updateOne(
          { _id: sentEmail.draftId, status: { $in: ["approved", "scheduled", "sent"] } },
          { $set: { status: "failed" } },
        );
        if (sentEmail.sequenceStep === 0) {
          await Lead.updateOne(
            { _id: sentEmail.leadId, status: "approved" },
            { $set: { status: "drafted" } },
          );
        }
      }
    }

    await WebhookEvent.updateOne(
      { eventId, lockId },
      { $set: { processedAt: new Date() }, $unset: { lockId: 1, lockUntil: 1 } },
    );
    return NextResponse.json({ received: true });
  } catch {
    await WebhookEvent.updateOne(
      { eventId, lockId },
      { $unset: { lockId: 1, lockUntil: 1 } },
    );
    return NextResponse.json(
      { error: "Webhook processing failed and can be retried." },
      { status: 503 },
    );
  }
}
