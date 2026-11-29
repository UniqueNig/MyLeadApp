import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { searchProfileInputSchema } from "@/lib/discovery/validation";
import { serializeSearchProfile } from "@/lib/discovery/serialize";
import { Niche } from "@/models/Niche";
import { SearchProfile } from "@/models/SearchProfile";

export async function GET(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  try {
    await connectToDatabase();
    const profiles = await SearchProfile.find().sort({ active: -1, name: 1 });
    return NextResponse.json({ profiles: profiles.map(serializeSearchProfile) });
  } catch {
    return NextResponse.json(
      { error: "Saved search profiles are temporarily unavailable." },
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
    return NextResponse.json({ error: "Enter valid profile details." }, { status: 400 });
  }

  const parsed = searchProfileInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the profile details." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const foundNiches = await Niche.countDocuments({
      _id: { $in: parsed.data.nicheIds },
      active: true,
    });
    if (foundNiches !== new Set(parsed.data.nicheIds).size) {
      return NextResponse.json(
        { error: "Choose active niches for this profile." },
        { status: 400 },
      );
    }

    const profile = await SearchProfile.create({
      ...parsed.data,
      nicheIds: [...new Set(parsed.data.nicheIds)],
      cities: [...new Set(parsed.data.cities.map((city) => city.trim()))],
      nextNicheIndex: 0,
      nextCityIndex: 0,
    });
    return NextResponse.json(
      { profile: serializeSearchProfile(profile) },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      { error: "The profile could not be saved." },
      { status: 503 },
    );
  }
}
