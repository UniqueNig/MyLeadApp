import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { enrichLeadDocument } from "@/lib/enrichment/run";
import { serializeLead } from "@/lib/leads/serialize";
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

    await enrichLeadDocument(lead);

    return NextResponse.json({ lead: serializeLead(lead) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "This lead could not be enriched.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
