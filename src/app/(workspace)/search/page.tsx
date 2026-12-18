import { connection } from "next/server";

import { SearchWorkspace } from "@/components/discovery/search-workspace";
import { connectToDatabase } from "@/lib/db";
import { serializeNiche, serializeSearchProfile } from "@/lib/discovery/serialize";
import { ensureNichePresets } from "@/lib/discovery/niches";
import { Niche } from "@/models/Niche";
import { SearchProfile } from "@/models/SearchProfile";
import { BusinessExclusion } from "@/models/BusinessExclusion";

export const metadata = { title: "Find leads" };

async function loadDiscovery() {
  await connectToDatabase();
  await ensureNichePresets();
  const [niches, profiles, exclusions] = await Promise.all([
    Niche.find().sort({ isPreset: -1, name: 1 }),
    SearchProfile.find().sort({ active: -1, name: 1 }),
    BusinessExclusion.find().sort({ type: 1, value: 1 }),
  ]);
  return { niches, profiles, exclusions };
}

export default async function SearchPage() {
  await connection();
  // Load inside try/catch, but build the page outside it: a try/catch can't
  // catch rendering errors, only data-loading ones.
  let data: Awaited<ReturnType<typeof loadDiscovery>> | null = null;
  try {
    data = await loadDiscovery();
  } catch {
    data = null;
  }
  if (data) {
    return (
      <SearchWorkspace
        initialNiches={data.niches.map(serializeNiche)}
        initialProfiles={data.profiles.map(serializeSearchProfile)}
        initialExclusions={data.exclusions.map((exclusion) => ({
          _id: exclusion._id.toString(),
          type: exclusion.type,
          value: exclusion.value,
        }))}
      />
    );
  }
  return (
    <div className="discovery-page">
      <p className="eyebrow">DISCOVERY AND RESEARCH</p>
      <h1>
        Find leads<span className="heading-period">.</span>
      </h1>
      <div className="leads-error-panel" role="alert">
        <strong>The discovery workspace could not load.</strong>
        <p>Check the database connection and refresh the page.</p>
      </div>
    </div>
  );
}
