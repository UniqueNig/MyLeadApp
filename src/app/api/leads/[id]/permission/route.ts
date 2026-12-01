import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiSession } from "@/lib/auth/api";
import { PERMISSION_BASES } from "@/lib/compliance/permission";
import { connectToDatabase } from "@/lib/db";
import { serializeLead } from "@/lib/leads/serialize";
import { Lead } from "@/models/Lead";

const permissionSchema = z
  .object({
    basis: z.enum(PERMISSION_BASES, { message: "Choose how permission was given." }),
    evidence: z
      .string()
      .trim()
      .min(10, "Describe when and how permission was given (at least 10 characters).")
      .max(500),
  })
  .strict();

type RouteContext = { params: Promise<{ id: string }> };

async function loadLead(context: RouteContext) {
  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) return null;
  await connectToDatabase();
  return Lead.findById(id);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter the permission details." }, { status: 400 });
  }
  const parsed = permissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter the permission details." },
      { status: 400 },
    );
  }

  try {
    const lead = await loadLead(context);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    if (!lead.email) {
      return NextResponse.json(
        { error: "Add the email address before recording permission for it." },
        { status: 409 },
      );
    }
    lead.contactPermission = {
      email: lead.email,
      basis: parsed.data.basis,
      evidence: parsed.data.evidence,
      recordedAt: new Date(),
    };
    await lead.save();
    return NextResponse.json({ lead: serializeLead(lead) });
  } catch {
    return NextResponse.json(
      { error: "Permission could not be saved. Try again shortly." },
      { status: 503 },
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  try {
    const lead = await loadLead(context);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    lead.contactPermission = undefined;
    await lead.save();
    return NextResponse.json({ lead: serializeLead(lead) });
  } catch {
    return NextResponse.json(
      { error: "Permission could not be removed. Try again shortly." },
      { status: 503 },
    );
  }
}
