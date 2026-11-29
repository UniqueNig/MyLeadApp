import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { nicheInputSchema } from "@/lib/discovery/validation";
import { ensureNichePresets, slugFromName } from "@/lib/discovery/niches";
import { serializeNiche } from "@/lib/discovery/serialize";
import { Niche } from "@/models/Niche";

export async function GET(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  try {
    await connectToDatabase();
    await ensureNichePresets();
    const niches = await Niche.find().sort({ isPreset: -1, name: 1 });
    return NextResponse.json({ niches: niches.map(serializeNiche) });
  } catch {
    return NextResponse.json(
      { error: "The niche library is temporarily unavailable." },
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
    return NextResponse.json({ error: "Enter valid niche details." }, { status: 400 });
  }

  const parsed = nicheInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the niche details." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const niche = await Niche.create({
      ...parsed.data,
      slug: slugFromName(parsed.data.name),
      isPreset: false,
    });
    return NextResponse.json({ niche: serializeNiche(niche) }, { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { error: "A niche with a similar name already exists." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "The niche could not be saved." }, { status: 503 });
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && "code" in error && error.code === 11000,
  );
}
