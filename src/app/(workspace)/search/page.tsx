import { connection } from "next/server";

import { SearchWorkspace } from "@/components/discovery/search-workspace";
import { connectToDatabase } from "@/lib/db";
import { serializeNiche, serializeSearchProfile } from "@/lib/discovery/serialize";
import { ensureNichePresets } from "@/lib/discovery/niches";
import { Niche } from "@/models/Niche";
import { SearchProfile } from "@/models/SearchProfile";
import { BusinessExclusion } from "@/models/BusinessExclusion";

export const metadata = { title: "Find leads" };

export default async function SearchPage() {
  await connection();
  try {
    await connectToDatabase();
    await ensureNichePresets();
    const [niches, profiles, exclusions] = await Promise.all([
      Niche.find().sort({ isPreset: -1, name: 1 }),
      SearchProfile.find().sort({ active: -1, name: 1 }),
      BusinessExclusion.find().sort({ type: 1, value: 1 }),
    ]);
    return (
      <SearchWorkspace
        initialNiches={niches.map(serializeNiche)}
        initialProfiles={profiles.map(serializeSearchProfile)}
        initialExclusions={exclusions.map((exclusion) => ({
          _id: exclusion._id.toString(),
          type: exclusion.type,
          value: exclusion.value,
        }))}
      />
    );
  } catch {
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
}
