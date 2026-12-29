import { createHash, randomUUID } from "node:crypto";

import { connectToDatabase } from "@/lib/db";
import { getAppEnv } from "@/lib/env";
import { isOutreachAllowed } from "@/lib/compliance/permission";
import { renderOutreachEmailHtml } from "@/lib/email/templates";
import { findLeadSuppression } from "@/lib/compliance/suppression";
import { personalSender, sendWithResend, ResendSendError } from "@/lib/sending/resend";
import {
  checkSendingHealth,
  getOrCreateSendingState,
  pauseSending,
} from "@/lib/sending/state";
import {
  dailyWarmupLimit,
  isWithinSendWindow,
  localDayRange,
  nextWindowStart,
} from "@/lib/sending/time";
import { recipientTimeZone } from "@/lib/sending/recipient-time";
import { advanceWarmup } from "@/lib/sending/warmup";
import { recheckDraftFinding, withdrawDraft } from "@/lib/drafts/recheck";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { SendingState } from "@/models/SendingState";
import { SentEmail } from "@/models/SentEmail";
import { UnsubscribeToken } from "@/models/UnsubscribeToken";
import {
  WorkspaceSettings,
  type WorkspaceSettingsDocument,
} from "@/models/WorkspaceSettings";

const LOCK_MS = 3 * 60_000;
const IDEMPOTENCY_WINDOW_MS = 20 * 60 * 60_000;
const MAX_ATTEMPTS = 8;

function sendIdempotencyKey(sequenceStep: number, draftId: string) {
  return sequenceStep === 0
    ? `fieldnote-initial-${draftId}`
    : `fieldnote-followup-${sequenceStep}-${draftId}`;
}

type SendingResult =
  | { status: "sent"; sentEmailId: string }
  | { status: "idle"; reason: string; nextWindowAt?: string; nextTimeZone?: string }
  | { status: "already_running" }
  | { status: "paused"; reason?: string }
  | { status: "configuration_missing"; missing: string[] }
  | { status: "retry_scheduled"; nextAttemptAt: string }
  | { status: "failed"; reason: string };

function isPublicHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !["localhost", "127.0.0.1", "::1"].includes(url.hostname.toLowerCase()) &&
      !url.hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
}

function randomSendDelay() {
  return (3 + Math.floor(Math.random() * 10)) * 60_000;
}

function retryDelay(attempt: number, retryAfterSeconds?: number) {
  const backoffSeconds = [60, 300, 900, 3600][Math.min(attempt - 1, 3)];
  return Math.min(6 * 60 * 60, Math.max(backoffSeconds, retryAfterSeconds ?? 0)) * 1000;
}

function extractUnsubscribeUrl(body: string) {
  const match = body.match(/https?:\/\/[^\s<>]+\/unsubscribe\/[A-Za-z0-9_-]{40,50}/i);
  if (!match) return null;
  try {
    return new URL(match[0].replace(/[.,)]+$/, ""));
  } catch {
    return null;
  }
}

async function failDraft(draftId: string, leadId: string, message: string) {
  const [draft, lead] = await Promise.all([
    EmailDraft.findById(draftId).lean(),
    Lead.findById(leadId).lean(),
  ]);
  const sequenceStep = draft?.sequenceStep ?? 0;
  if (draft && lead) {
    const idempotencyKey = sendIdempotencyKey(sequenceStep, draftId);
    try {
      await SentEmail.create({
        leadId: lead._id,
        draftId: draft._id,
        sequenceStep,
        idempotencyKey,
        to: lead.email || "recipient unavailable",
        subject: draft.subject,
        status: "failed",
        attempts: 0,
        error: message,
      });
    } catch (error) {
      if ((error as { code?: number })?.code !== 11000) throw error;
      await SentEmail.updateOne(
        { draftId: draft._id, status: { $in: ["sending", "retrying"] } },
        { $set: { status: "failed", error: message }, $unset: { nextAttemptAt: 1 } },
      );
    }
  }
  await EmailDraft.updateOne(
    { _id: draftId, status: { $in: ["approved", "scheduled"] } },
    { $set: { status: "failed" } },
  );
  if (lead?.status === "approved" && sequenceStep === 0) {
    await Lead.updateOne(
      { _id: leadId, status: "approved" },
      { $set: { status: lead.emailStatus === "invalid" ? "invalid" : "drafted" } },
    );
  }
}

async function validateForSend(input: {
  draftId: string;
  leadId: string;
  expectedEmail?: string;
  settings: WorkspaceSettingsDocument;
  appBaseUrl: string;
}) {
  const draft = await EmailDraft.findById(input.draftId);
  const lead = await Lead.findById(input.leadId);
  if (!draft || !lead)
    return { ok: false as const, error: "The approved draft or lead no longer exists." };
  if (
    !(["approved", "scheduled"] as string[]).includes(draft.status) ||
    !draft.approvedAt
  ) {
    return {
      ok: false as const,
      error: "The draft no longer has active owner approval.",
    };
  }
  if (
    !lead.email ||
    (input.expectedEmail &&
      lead.email.toLowerCase() !== input.expectedEmail.toLowerCase()) ||
    lead.emailStatus !== "valid" ||
    !lead.emailSourceUrl ||
    !lead.emailFoundAt ||
    (draft.sequenceStep === 0 ? lead.status !== "approved" : lead.status !== "sent")
  ) {
    return {
      ok: false as const,
      error: "The lead email or its public source changed after approval.",
    };
  }
  if (!isOutreachAllowed(lead, input.settings.outreachBasis)) {
    return {
      ok: false as const,
      error: "Your outreach rule doesn’t allow this address without recorded permission.",
    };
  }
  if (lead.score < input.settings.scoreThreshold) {
    return {
      ok: false as const,
      error: "The lead is now below the configured score threshold.",
    };
  }
  if (await findLeadSuppression({ email: lead.email, domain: lead.domain })) {
    return {
      ok: false as const,
      error: "The recipient or business domain is suppressed.",
    };
  }
  if (draft.sequenceStep > 0) {
    if (!input.settings.followUpsEnabled) {
      return { ok: false as const, error: "Follow-ups were disabled after approval." };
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
        error: "A reply or delivery stop prevents this follow-up.",
      };
    }
    const previousSend = messages.find(
      (message) =>
        message.sequenceStep === draft.sequenceStep - 1 &&
        ["sent", "delivered"].includes(message.status) &&
        Boolean(message.sentAt),
    );
    if (!previousSend) {
      return {
        ok: false as const,
        error: "The prior sequence step has not been confirmed as sent.",
      };
    }
  }
  if (
    !input.settings.senderName ||
    !input.settings.senderRole ||
    !input.settings.portfolioUrl ||
    !input.settings.postalAddress ||
    !draft.body.includes(input.settings.senderName) ||
    !draft.body.includes(input.settings.senderRole) ||
    !draft.body.includes(input.settings.portfolioUrl) ||
    !draft.body.includes(
      input.settings.postalAddress.replace(/\r?\n/g, ", ").replace(/\s+/g, " ").trim(),
    )
  ) {
    return {
      ok: false as const,
      error:
        "The current sender identity or postal footer no longer matches this approval.",
    };
  }
  if (
    /<[^>]+>|\*\*|^#{1,6}\s/m.test(draft.body) ||
    !/reply.+no thanks/i.test(draft.body)
  ) {
    return {
      ok: false as const,
      error: "The approved email is not plain text or is missing its opt-out sentence.",
    };
  }
  const unsubscribeUrl = extractUnsubscribeUrl(draft.body);
  if (!unsubscribeUrl || unsubscribeUrl.origin !== new URL(input.appBaseUrl).origin) {
    return {
      ok: false as const,
      error: "The approved unsubscribe link does not use the configured public app URL.",
    };
  }
  const token = unsubscribeUrl.pathname.match(
    /\/unsubscribe\/([A-Za-z0-9_-]{40,50})$/,
  )?.[1];
  if (!token)
    return { ok: false as const, error: "The approved unsubscribe link is invalid." };
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const unsubscribeToken = await UnsubscribeToken.findOne({
    tokenHash,
    leadId: lead._id,
    email: lead.email,
    consumedAt: { $exists: false },
  });
  if (!unsubscribeToken) {
    return {
      ok: false as const,
      error: "The unsubscribe link no longer matches the current recipient.",
    };
  }
  if (draft.sequenceStep === 0) {
    const priorInitial = await SentEmail.exists({
      leadId: lead._id,
      sequenceStep: 0,
      sentAt: { $exists: true },
      draftId: { $ne: draft._id },
    });
    if (priorInitial)
      return {
        ok: false as const,
        error: "An initial email was already sent to this lead.",
      };
  } else if (
    await SentEmail.exists({ leadId: lead._id, sequenceStep: draft.sequenceStep })
  ) {
    return { ok: false as const, error: "This follow-up step was already processed." };
  }
  return { ok: true as const, draft, lead, unsubscribeUrl: unsubscribeUrl.toString() };
}

async function markPermanentlyFailed(
  sentEmailId: string,
  draftId: string,
  leadId: string,
  sequenceStep: number,
  message: string,
) {
  await SentEmail.updateOne(
    { _id: sentEmailId, status: { $in: ["sending", "retrying"] } },
    { $set: { status: "failed", error: message }, $unset: { nextAttemptAt: 1 } },
  );
  await EmailDraft.updateOne(
    { _id: draftId, status: { $in: ["approved", "scheduled"] } },
    { $set: { status: "failed" } },
  );
  if (sequenceStep === 0) {
    await Lead.updateOne(
      { _id: leadId, status: "approved" },
      { $set: { status: "drafted" } },
    );
  }
}

export async function runSendingAutomation(baseUrl: string): Promise<SendingResult> {
  const env = getAppEnv();
  await connectToDatabase();
  const settings = await WorkspaceSettings.findOne({ key: "owner" });
  const replyTo = settings?.replyToEmail || env.REPLY_TO_EMAIL;
  const missing = [
    ...(!env.RESEND_API_KEY ? ["Resend API key"] : []),
    ...(!env.RESEND_FROM_EMAIL ? ["verified sender address"] : []),
    ...(!env.RESEND_WEBHOOK_SECRET ? ["Resend webhook secret"] : []),
    ...(!replyTo ? ["reply-to inbox"] : []),
    ...(!isPublicHttpsUrl(env.APP_BASE_URL || baseUrl) ? ["public HTTPS app URL"] : []),
  ];
  if (!settings)
    return { status: "configuration_missing", missing: [...missing, "sender profile"] };
  if (missing.length) return { status: "configuration_missing", missing };

  const state = await getOrCreateSendingState();
  if (!state)
    return { status: "failed", reason: "The sending state could not be loaded." };
  const now = new Date();
  const lockId = randomUUID();
  const claimed = await SendingState.findOneAndUpdate(
    {
      key: "owner",
      $or: [{ lockUntil: { $exists: false } }, { lockUntil: { $lte: now } }],
    },
    { $set: { lockId, lockUntil: new Date(now.getTime() + LOCK_MS) } },
    { returnDocument: "after" },
  );
  if (!claimed) return { status: "already_running" };

  try {
    if (claimed.paused) return { status: "paused", reason: claimed.pauseReason };
    const health = await checkSendingHealth();
    if (!health.safe) {
      await pauseSending(
        health.reason,
        health.reason === "complaint"
          ? "A complaint requires owner review."
          : "The recent bounce rate exceeded 4%.",
      );
      return { status: "paused", reason: health.reason };
    }

    // The send window applies in each recipient's local time (checked per
    // draft below), so there's no global window check here.
    if (claimed.nextSendAt && claimed.nextSendAt > now) {
      return { status: "idle", reason: "spacing_delay" };
    }

    const day = localDayRange(now, settings.timeZone);
    const sentToday = await SentEmail.countDocuments({
      sentAt: { $gte: day.start, $lt: day.end },
    });
    const warmup = await advanceWarmup(claimed, now);
    const cap = dailyWarmupLimit(now, warmup, settings.dailyCap);
    if (sentToday >= cap) return { status: "idle", reason: "daily_cap" };

    const staleSendingAt = new Date(now.getTime() - LOCK_MS);
    let queued = await SentEmail.findOne({
      $or: [
        { status: "retrying", nextAttemptAt: { $lte: now } },
        { status: "sending", lastAttemptAt: { $lte: staleSendingAt } },
      ],
    }).sort({ createdAt: 1 });

    let draftId: string;
    let leadId: string;
    let expectedEmail: string | undefined;
    if (queued) {
      if (
        now.getTime() - queued.createdAt.getTime() > IDEMPOTENCY_WINDOW_MS ||
        queued.attempts >= MAX_ATTEMPTS
      ) {
        await markPermanentlyFailed(
          queued._id.toString(),
          queued.draftId.toString(),
          queued.leadId.toString(),
          queued.sequenceStep,
          "The safe retry window expired before delivery could be confirmed.",
        );
        return { status: "failed", reason: "retry_window_expired" };
      }
      draftId = queued.draftId.toString();
      leadId = queued.leadId.toString();
      expectedEmail = queued.to;
    } else {
      const approved = await EmailDraft.find({
        status: { $in: ["approved", "scheduled"] },
        approvedAt: { $exists: true },
        $or: [{ scheduledFor: { $exists: false } }, { scheduledFor: { $lte: now } }],
      })
        .sort({ approvedAt: 1, createdAt: 1 })
        .limit(50);
      if (!approved.length) return { status: "idle", reason: "no_approved_drafts" };

      // Oldest approved draft whose recipient is inside the send window in
      // their own local time, so emails arrive in the recipient's morning.
      const recipients = await Lead.find({
        _id: { $in: approved.map((item) => item.leadId) },
      })
        .select({ country: 1, city: 1 })
        .lean();
      const recipientById = new Map(
        recipients.map((lead) => [lead._id.toString(), lead]),
      );
      let draft: (typeof approved)[number] | undefined;
      const waitingZones = new Set<string>();
      for (const candidate of approved) {
        const recipient = recipientById.get(candidate.leadId.toString());
        const timeZone = await recipientTimeZone(recipient ?? {}, settings.timeZone);
        if (
          isWithinSendWindow(now, {
            timeZone,
            start: settings.sendWindowStart,
            end: settings.sendWindowEnd,
          })
        ) {
          draft = candidate;
          break;
        }
        waitingZones.add(timeZone);
      }
      if (!draft) {
        // Tell the owner when the earliest waiting email can go out.
        let next: { at: Date; timeZone: string } | undefined;
        for (const timeZone of waitingZones) {
          const at = nextWindowStart(now, {
            timeZone,
            start: settings.sendWindowStart,
            end: settings.sendWindowEnd,
          });
          if (at && (!next || at < next.at)) next = { at, timeZone };
        }
        return {
          status: "idle",
          reason: "outside_send_window",
          ...(next
            ? { nextWindowAt: next.at.toISOString(), nextTimeZone: next.timeZone }
            : {}),
        };
      }
      draftId = draft._id.toString();
      leadId = draft.leadId.toString();
      if (await SentEmail.exists({ draftId: draft._id })) {
        return { status: "idle", reason: "draft_already_processed" };
      }
      // Never send a claim that isn't true: re-check older research first.
      const recipientLead = await Lead.findById(draft.leadId);
      if (recipientLead) {
        const recheck = await recheckDraftFinding(draft, recipientLead);
        if (!recheck.ok) {
          await withdrawDraft(draft, recheck.reason);
          return { status: "idle", reason: "finding_withdrawn" };
        }
      }
    }

    const eligible = await validateForSend({
      draftId,
      leadId,
      expectedEmail,
      settings,
      appBaseUrl: env.APP_BASE_URL || baseUrl,
    });
    if (!eligible.ok) {
      if (queued) {
        await markPermanentlyFailed(
          queued._id.toString(),
          draftId,
          leadId,
          queued.sequenceStep,
          eligible.error,
        );
      } else {
        await failDraft(draftId, leadId, eligible.error);
      }
      return { status: "failed", reason: eligible.error };
    }

    if (queued) {
      const claimedEmail = await SentEmail.findOneAndUpdate(
        { _id: queued._id, status: { $in: ["retrying", "sending"] } },
        {
          $set: { status: "sending", lastAttemptAt: now },
          $inc: { attempts: 1 },
          $unset: { nextAttemptAt: 1 },
        },
        { returnDocument: "after" },
      );
      if (!claimedEmail) return { status: "idle", reason: "retry_claimed_elsewhere" };
      queued = claimedEmail;
    } else {
      try {
        queued = await SentEmail.create({
          leadId: eligible.lead._id,
          draftId: eligible.draft._id,
          sequenceStep: eligible.draft.sequenceStep,
          idempotencyKey: sendIdempotencyKey(
            eligible.draft.sequenceStep,
            eligible.draft._id.toString(),
          ),
          to: eligible.lead.email,
          subject: eligible.draft.subject,
          status: "sending",
          attempts: 1,
          lastAttemptAt: now,
        });
      } catch (error) {
        if ((error as { code?: number })?.code === 11000) {
          return { status: "idle", reason: "draft_already_claimed" };
        }
        throw error;
      }
    }

    const stillEnabled = await SendingState.exists({ key: "owner", paused: false });
    if (!stillEnabled) {
      const nextAttemptAt = new Date(Date.now() + 60_000);
      await SentEmail.updateOne(
        { _id: queued._id, status: "sending" },
        {
          $set: {
            status: "retrying",
            nextAttemptAt,
            error: "Sending was paused before the provider request.",
          },
          $inc: { attempts: -1 },
        },
      );
      return { status: "paused" };
    }

    const immediatelyEligible = await validateForSend({
      draftId,
      leadId,
      expectedEmail,
      settings,
      appBaseUrl: env.APP_BASE_URL || baseUrl,
    });
    if (!immediatelyEligible.ok) {
      await markPermanentlyFailed(
        queued._id.toString(),
        draftId,
        leadId,
        queued.sequenceStep,
        immediatelyEligible.error,
      );
      return { status: "failed", reason: immediatelyEligible.error };
    }

    try {
      const { resendId } = await sendWithResend({
        env,
        from: personalSender(env.RESEND_FROM_EMAIL!, settings.senderName),
        to: immediatelyEligible.lead.email!,
        replyTo: replyTo!,
        subject: immediatelyEligible.draft.subject,
        text: immediatelyEligible.draft.body,
        html: renderOutreachEmailHtml({
          subject: immediatelyEligible.draft.subject,
          body: immediatelyEligible.draft.body,
          sender: {
            name: settings.senderName,
            role: settings.senderRole,
            portfolioUrl: settings.portfolioUrl,
            postalAddress: settings.postalAddress,
          },
          unsubscribeUrl: immediatelyEligible.unsubscribeUrl,
        }),
        unsubscribeUrl: immediatelyEligible.unsubscribeUrl,
        draftId,
        leadId,
        sequenceStep: immediatelyEligible.draft.sequenceStep,
      });
      await SentEmail.updateOne(
        { _id: queued._id, status: "sending" },
        {
          $set: { status: "sent", resendId, sentAt: new Date() },
          $unset: { error: 1, nextAttemptAt: 1 },
        },
      );
      await EmailDraft.updateOne(
        { _id: draftId, status: { $in: ["approved", "scheduled"] } },
        { $set: { status: "sent" } },
      );
      if (immediatelyEligible.draft.sequenceStep === 0) {
        await Lead.updateOne(
          { _id: leadId, status: "approved" },
          { $set: { status: "sent" } },
        );
      }
      const sentAt = new Date();
      await SendingState.updateOne(
        { key: "owner", firstSentAt: { $exists: false } },
        { $set: { firstSentAt: sentAt } },
      );
      await SendingState.updateOne(
        { key: "owner" },
        {
          $set: {
            lastSentAt: sentAt,
            nextSendAt: new Date(sentAt.getTime() + randomSendDelay()),
          },
        },
      );
      return { status: "sent", sentEmailId: queued._id.toString() };
    } catch (error) {
      const sendError =
        error instanceof ResendSendError
          ? error
          : new ResendSendError("The email provider returned an unexpected error.", {
              retryable: true,
            });
      const attempt = queued.attempts;
      const expired = now.getTime() - queued.createdAt.getTime() >= IDEMPOTENCY_WINDOW_MS;
      if (!sendError.retryable || expired || attempt >= MAX_ATTEMPTS) {
        await markPermanentlyFailed(
          queued._id.toString(),
          draftId,
          leadId,
          queued.sequenceStep,
          sendError.message,
        );
        return { status: "failed", reason: sendError.message };
      }
      const nextAttemptAt = new Date(
        now.getTime() + retryDelay(attempt, sendError.retryAfterSeconds),
      );
      await SentEmail.updateOne(
        { _id: queued._id, status: "sending" },
        {
          $set: { status: "retrying", nextAttemptAt, error: sendError.message },
        },
      );
      return { status: "retry_scheduled", nextAttemptAt: nextAttemptAt.toISOString() };
    }
  } finally {
    await SendingState.updateOne(
      { key: "owner", lockId },
      { $unset: { lockId: 1, lockUntil: 1 } },
    );
  }
}
