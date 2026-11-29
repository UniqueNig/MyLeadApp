import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiSession } from "@/lib/auth/api";
import { findLeadSuppression } from "@/lib/compliance/suppression";
import { issueUnsubscribeToken } from "@/lib/compliance/unsubscribe";
import { connectToDatabase } from "@/lib/db";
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
        { error: "Add a business email before creating an opt-out link." },
        { status: 400 },
      );
    }
    if (!z.string().email().safeParse(lead.email).success) {
      return NextResponse.json(
        { error: "Add a valid business email before creating an opt-out link." },
        { status: 400 },
      );
    }
    if (await findLeadSuppression({ email: lead.email, domain: lead.domain })) {
      return NextResponse.json(
        { error: "This address or its business domain is already suppressed." },
        { status: 409 },
      );
    }

    const baseUrl = process.env.APP_BASE_URL || request.nextUrl.origin;
    const result = await issueUnsubscribeToken(lead, baseUrl);
    return NextResponse.json({ url: result.url });
  } catch {
    return NextResponse.json(
      { error: "The opt-out link could not be created." },
      { status: 503 },
    );
  }
}
