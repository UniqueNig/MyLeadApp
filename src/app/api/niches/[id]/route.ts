import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { nicheInputSchema } from "@/lib/discovery/validation";
import { presetNichePatch, slugFromName } from "@/lib/discovery/niches";
import { serializeNiche } from "@/lib/discovery/serialize";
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
  if (!id) return NextResponse.json({ error: "Niche not found." }, { status: 404 });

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
    const niche = await Niche.findById(id);
    if (!niche) return NextResponse.json({ error: "Niche not found." }, { status: 404 });

    const slug = slugFromName(parsed.data.name);
    if (await Niche.exists({ slug, _id: { $ne: niche._id } })) {
      return NextResponse.json(
        { error: "A niche with a similar name already exists." },
        { status: 409 },
      );
    }

    niche.set({ ...parsed.data, slug, isPreset: niche.isPreset });
    await niche.save();
    return NextResponse.json({ niche: serializeNiche(niche) });
  } catch {
    return NextResponse.json(
      { error: "The niche could not be updated." },
      { status: 503 },
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const id = await readId(context);
  if (!id) return NextResponse.json({ error: "Niche not found." }, { status: 404 });

  try {
    await connectToDatabase();
    const niche = await Niche.findById(id);
    if (!niche) return NextResponse.json({ error: "Niche not found." }, { status: 404 });

    if (niche.isPreset) {
      niche.active = false;
      await niche.save();
      return NextResponse.json({ ok: true, archived: true });
    }

    if (await SearchProfile.exists({ nicheIds: niche._id })) {
      return NextResponse.json(
        { error: "Remove this niche from its saved search profiles before deleting it." },
        { status: 409 },
      );
    }

    await niche.deleteOne();
    return NextResponse.json({ ok: true, archived: false });
  } catch {
    return NextResponse.json(
      { error: "The niche could not be deleted." },
      { status: 503 },
    );
  }
}
