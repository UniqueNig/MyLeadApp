import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { verifyLeadDocument } from "@/lib/email/verify-lead";
import { emailTypeFor } from "@/lib/enrichment/analyze";
import { serializeLead } from "@/lib/leads/serialize";
import { Lead } from "@/models/Lead";

// The owner attaches an address they found published on a public page
// (Facebook, Instagram, Google Maps, a directory). The page is kept as evidence.
const contactEmailSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .email("Enter the email address exactly as it is published."),
    sourceUrl: z
      .string()
      .trim()
      .max(2048)
      .url("Paste the full link of the page where you saw this email.")
      .refine(
        (value) => /^https?:\/\//i.test(value),
        "The source link must start with http:// or https://.",
      ),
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
    return NextResponse.json(
      { error: "Enter the email and its source." },
      { status: 400 },
    );
  }
  const parsed = contactEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter the email and its source." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const lead = await Lead.findById(id);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    if (!["new", "qualified", "drafted"].includes(lead.status)) {
      return NextResponse.json(
        {
          error:
            "This lead is past initial outreach; edit it from the full form instead.",
        },
        { status: 409 },
      );
    }

    lead.set({
      email: parsed.data.email,
      emailType: emailTypeFor(parsed.data.email),
      emailSourceUrl: parsed.data.sourceUrl,
      emailFoundAt: new Date(),
      emailStatus: "unverified",
    });
    await lead.save();

    // Run the free technical checks straight away so the owner sees the result.
    let check: { message: string } | null = null;
    try {
      check = await verifyLeadDocument(lead);
    } catch {
      check = null;
    }
    return NextResponse.json({
      lead: serializeLead(lead),
      message: check
        ? `Email saved. ${check.message}`
        : "Email saved. The email check could not run; use Verify email to retry.",
    });
  } catch {
    return NextResponse.json(
      { error: "The email could not be saved. Try again shortly." },
      { status: 503 },
    );
  }
}
