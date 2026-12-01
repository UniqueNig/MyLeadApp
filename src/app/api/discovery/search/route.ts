import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { discoverySearchSchema } from "@/lib/discovery/validation";
import { discoverAndImportBusinesses } from "@/lib/discovery/run-search";
import { serializeLead } from "@/lib/leads/serialize";
import { Niche } from "@/models/Niche";
import { SearchProfile } from "@/models/SearchProfile";

export async function POST(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid search details." }, { status: 400 });
  }

  const parsed = discoverySearchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the search details." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const niche = await Niche.findOne({ _id: parsed.data.nicheId, active: true });
    if (!niche) {
      return NextResponse.json(
        { error: "Choose an active niche before searching." },
        { status: 404 },
      );
    }

    let profile = null;
    if (parsed.data.profileId) {
      profile = await SearchProfile.findOne({ _id: parsed.data.profileId, active: true });
      if (
        !profile ||
        !profile.nicheIds.some((id) => id.toString() === niche._id.toString()) ||
        !profile.cities.some(
          (item) =>
            item.trim().toLocaleLowerCase("en") ===
            parsed.data.city.toLocaleLowerCase("en"),
        ) ||
        profile.country.toLocaleLowerCase("en") !==
          parsed.data.country.toLocaleLowerCase("en")
      ) {
        return NextResponse.json(
          { error: "Choose a niche and city included in the selected search profile." },
          { status: 400 },
        );
      }
    }

    const discovery = await discoverAndImportBusinesses({
      niche,
      city: parsed.data.city,
      country: parsed.data.country,
      maxResults: parsed.data.maxResults,
    });

    if (profile) {
      profile.lastRunAt = new Date();
      profile.nextNicheIndex =
        (profile.nicheIds.findIndex((id) => id.equals(niche._id)) + 1) %
        profile.nicheIds.length;
      profile.nextCityIndex =
        (profile.cities.findIndex(
          (item) =>
            item.trim().toLocaleLowerCase("en") ===
            parsed.data.city.toLocaleLowerCase("en"),
        ) +
          1) %
        profile.cities.length;
      await profile.save();
    }

    return NextResponse.json({
      searched: discovery.searched,
      imported: discovery.imported,
      updated: discovery.updated,
      duplicates: discovery.duplicates,
      excluded: discovery.excluded,
      maxResults: parsed.data.maxResults,
      searchedLocation: discovery.searchedLocation,
      leads: discovery.leads.map(serializeLead),
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Business search is temporarily unavailable.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
