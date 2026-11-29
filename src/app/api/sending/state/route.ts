import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { getAppEnv } from "@/lib/env";
import { getOrCreateSendingState } from "@/lib/sending/state";
import { SendingState } from "@/models/SendingState";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";


const updateSchema = z
  .object({ paused: z.boolean(), confirmResume: z.boolean().optional() })
  .strict();

function isPublicHttpsUrl(value?: string) {
  if (!value) return false;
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

export async function GET(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;
  try {
    await connectToDatabase();
    const env = getAppEnv();
    const [state, settings] = await Promise.all([
      getOrCreateSendingState(),
      WorkspaceSettings.findOne({ key: "owner" }).lean(),
    ]);
    const configuration = {
      apiKey: Boolean(env.RESEND_API_KEY),
      senderAddress: Boolean(env.RESEND_FROM_EMAIL),
      webhookSecret: Boolean(env.RESEND_WEBHOOK_SECRET),
      publicAppUrl: isPublicHttpsUrl(env.APP_BASE_URL),
      replyTo: Boolean(settings?.replyToEmail || env.REPLY_TO_EMAIL),
      cronSecret: Boolean(env.CRON_SECRET),
      senderProfile: Boolean(
        settings?.senderName &&
        settings.senderRole &&
        settings.portfolioUrl &&
        settings.postalAddress,
      ),
    };
    return NextResponse.json({
      state: {
        paused: state?.paused ?? false,
        pauseReason: state?.pauseReason,
        pausedAt: state?.pausedAt?.toISOString(),
        nextSendAt: state?.nextSendAt?.toISOString(),
        lastSentAt: state?.lastSentAt?.toISOString(),
        lastError: state?.lastError,
      },
      configuration,
      ready: Object.values(configuration).every(Boolean),
    });
  } catch {
    return NextResponse.json(
      { error: "Sending status is temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose pause or resume." }, { status: 400 });
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success)
    return NextResponse.json({ error: "Choose pause or resume." }, { status: 400 });

  try {
    await connectToDatabase();
    const state = await getOrCreateSendingState();
    if (!state)
      return NextResponse.json(
        { error: "Sending status is unavailable." },
        { status: 503 },
      );
    if (!parsed.data.paused && state.paused && !parsed.data.confirmResume) {
      return NextResponse.json(
        { error: "Confirm that you reviewed the pause reason before resuming." },
        { status: 400 },
      );
    }
    if (parsed.data.paused) {
      await SendingState.updateOne(
        { key: "owner" },
        { $set: { paused: true, pauseReason: "manual", pausedAt: new Date() } },
      );
    } else {
      await SendingState.updateOne(
        { key: "owner" },
        {
          $set: {
            paused: false,
            complaintReviewedAt: new Date(),
            bounceRateReviewedAt: new Date(),
          },
          $unset: { pauseReason: 1, pausedAt: 1, lastError: 1 },
        },
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Sending status could not be changed." },
      { status: 503 },
    );
  }
}
