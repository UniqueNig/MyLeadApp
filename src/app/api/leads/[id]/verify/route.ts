import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { verifyLeadDocument } from "@/lib/email/verify-lead";
import { Lead } from "@/models/Lead";

type RouteContext = { params: Promise<{ id: string }> };


export async function POST(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  try {
    await connectToDatabase();
    const lead = await Lead.findById(id);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    if (!lead.email) {
      return NextResponse.json(
        { error: "Add a business email before checking it." },
        { status: 400 },
      );
    }

    const result = await verifyLeadDocument(lead);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Email checks are temporarily unavailable. Try again shortly." },
      { status: 503 },
    );
  }
}
