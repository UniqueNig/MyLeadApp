import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { searchProfileInputSchema } from "@/lib/discovery/validation";
import { serializeSearchProfile } from "@/lib/discovery/serialize";
import { Niche } from "@/models/Niche";
import { SearchProfile } from "@/models/SearchProfile";

type RouteContext = { params: Promise<{ id: string }> };

async function readId(context: RouteContext) {
  const { id } = await context.params;
  return mongoose.isValidObjectId(id) ? id : null;
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const id = await readId(context);
  if (!id) return NextResponse.json({ error: "Profile not found." }, { status: 404 });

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
    const profile = await SearchProfile.findById(id);
    if (!profile) {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }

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

    profile.set({
      ...parsed.data,
      nicheIds: [...new Set(parsed.data.nicheIds)],
      cities: [...new Set(parsed.data.cities.map((city) => city.trim()))],
      nextNicheIndex: 0,
      nextCityIndex: 0,
    });
    await profile.save();
    return NextResponse.json({ profile: serializeSearchProfile(profile) });
  } catch {
    return NextResponse.json(
      { error: "The profile could not be updated." },
      { status: 503 },
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const id = await readId(context);
  if (!id) return NextResponse.json({ error: "Profile not found." }, { status: 404 });

  try {
    await connectToDatabase();
    const deleted = await SearchProfile.findByIdAndDelete(id);
    if (!deleted)
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "The profile could not be deleted." },
      { status: 503 },
    );
  }
}
