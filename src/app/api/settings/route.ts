import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { workspaceSettingsInputSchema } from "@/lib/settings/validation";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

const DEFAULT_SETTINGS = {
  senderName: "",
  senderRole: "",
  senderBio: "",
  portfolioUrl: "",
  techStack: [] as string[],
  sampleProjects: [] as { name: string; description?: string; url?: string }[],
  offerDescription: "",
  pricingNotes: "",
  postalAddress: "",
  scoreThreshold: 40,
  replyToEmail: "",
  dailyCap: 20,
  sendWindowStart: "09:00",
  sendWindowEnd: "16:00",
  timeZone: "Africa/Lagos",
  followUpsEnabled: false,
  searchWorldwide: true,
  outreachBasis: "consent_required",
};

export async function GET(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  try {
    await connectToDatabase();
    const settings = await WorkspaceSettings.findOne({ key: "owner" }).lean();
    return NextResponse.json({ settings: settings ?? DEFAULT_SETTINGS });
  } catch {
    return NextResponse.json(
      { error: "Workspace settings are temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid sender details." }, { status: 400 });
  }
  const parsed = workspaceSettingsInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the sender details." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const settings = await WorkspaceSettings.findOneAndUpdate(
      { key: "owner" },
      { $set: parsed.data, $setOnInsert: { key: "owner" } },
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    ).lean();
    return NextResponse.json({ settings });
  } catch {
    return NextResponse.json(
      { error: "Workspace settings could not be saved." },
      { status: 503 },
    );
  }
}
