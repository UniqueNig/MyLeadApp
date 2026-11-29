import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { serializeLead } from "@/lib/leads/serialize";
import { Lead } from "@/models/Lead";
import { SentEmail } from "@/models/SentEmail";

const statusSchema = z
  .object({
    status: z.enum(["replied", "interested", "not_interested"]),
    nextActionAt: z.string().date().nullable().optional(),
  })
  .strict();

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose a valid lead status." }, { status: 400 });
  }
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Choose a valid lead status." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const lead = await Lead.findById(id);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

    lead.status = parsed.data.status;
    if (parsed.data.nextActionAt !== undefined) {
      lead.nextActionAt = parsed.data.nextActionAt
        ? new Date(`${parsed.data.nextActionAt}T12:00:00.000Z`)
        : undefined;
    }
    await lead.save();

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

    return NextResponse.json({ lead: serializeLead(lead) });
  } catch {
    return NextResponse.json(
      { error: "The lead status could not be updated. Try again shortly." },
      { status: 503 },
    );
  }
}
