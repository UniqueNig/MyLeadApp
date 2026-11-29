import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { isDuplicateKeyError } from "@/lib/leads/errors";
import { normalizeLeadInput } from "@/lib/leads/normalize";
import { serializeLead } from "@/lib/leads/serialize";
import { leadInputSchema } from "@/lib/leads/validation";
import { Lead } from "@/models/Lead";
import { SentEmail } from "@/models/SentEmail";

type RouteContext = { params: Promise<{ id: string }> };

async function getLeadId(context: RouteContext) {
  const { id } = await context.params;
  return mongoose.isValidObjectId(id) ? id : null;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const id = await getLeadId(context);
  if (!id) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

  try {
    await connectToDatabase();
    const lead = await Lead.findById(id);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    return NextResponse.json({ lead: serializeLead(lead) });
  } catch {
    return NextResponse.json(
      { error: "Lead details are temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const id = await getLeadId(context);
  if (!id) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid lead details." }, { status: 400 });
  }

  const parsed = leadInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the lead details." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const lead = await Lead.findById(id);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

    const normalized = normalizeLeadInput(parsed.data);
    if (
      normalized.domain &&
      (await Lead.exists({ domain: normalized.domain, _id: { $ne: lead._id } }))
    ) {
      return NextResponse.json(
        { error: "Another lead already uses this website domain." },
        { status: 409 },
      );
    }

    const emailChanged = lead.email !== normalized.email;
    const sourceChanged = lead.emailSourceUrl !== normalized.emailSourceUrl;
    lead.set({
      ...normalized,
      status: normalized.status ?? lead.status,
      emailStatus: emailChanged ? "unverified" : lead.emailStatus,
      emailFoundAt: normalized.emailSourceUrl
        ? emailChanged || sourceChanged
          ? new Date()
          : lead.emailFoundAt
        : undefined,
    });
    await lead.save();
    if (
      [
        "replied",
        "interested",
        "not_interested",
        "meeting_booked",
        "won",
        "lost",
      ].includes(lead.status)
    ) {
      const initialSend = await SentEmail.findOne({
        leadId: lead._id,
        sequenceStep: 0,
        status: { $in: ["sent", "delivered"] },
        sentAt: { $exists: true },
      });
      if (initialSend) {
        initialSend.repliedAt ??= new Date();
        await initialSend.save();
      }
    }
    return NextResponse.json({ lead: serializeLead(lead) });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { error: "Another lead already uses this website or place ID." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "The lead could not be updated. Try again shortly." },
      { status: 503 },
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const id = await getLeadId(context);
  if (!id) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

  try {
    await connectToDatabase();
    const deleted = await Lead.findByIdAndDelete(id);
    if (!deleted) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "The lead could not be deleted. Try again shortly." },
      { status: 503 },
    );
  }
}
