import { BusinessExclusion } from "@/models/BusinessExclusion";
import { Lead } from "@/models/Lead";
import type { LeadDocument } from "@/models/Lead";
import type { NicheDocument } from "@/models/Niche";
import { searchOpenStreetMap } from "@/lib/discovery/osm";
import { isDuplicateKeyError } from "@/lib/leads/errors";
import { domainFromWebsite, escapeRegex } from "@/lib/leads/normalize";

export async function discoverAndImportBusinesses(input: {
  niche: NicheDocument;
  city: string;
  country: string;
  maxResults: number;
}) {
  const discovery = await searchOpenStreetMap(
    input.niche,
    input.city,
    input.country,
    input.maxResults,
  );
  const exclusions = await BusinessExclusion.find().lean();
  const eligibleBusinesses = discovery.businesses.filter((business) => {
    const name = business.companyName.toLocaleLowerCase("en");
    const domain = domainFromWebsite(business.website);
    return !exclusions.some((exclusion) =>
      exclusion.type === "domain"
        ? domain === exclusion.normalizedValue
        : name.includes(exclusion.normalizedValue),
    );
  });
  const excluded = discovery.businesses.length - eligibleBusinesses.length;

  const placeIds = eligibleBusinesses.map((business) => business.placeId);
  const domains = eligibleBusinesses
    .map((business) => domainFromWebsite(business.website))
    .filter((domain): domain is string => Boolean(domain));
  const existing =
    placeIds.length || domains.length
      ? await Lead.find({
          $or: [
            ...(placeIds.length ? [{ placeId: { $in: placeIds } }] : []),
            ...(domains.length ? [{ domain: { $in: domains } }] : []),
          ],
        }).select({ placeId: 1, domain: 1 })
      : [];
  const existingPlaces = new Set(existing.map((lead) => lead.placeId).filter(Boolean));
  const existingDomains = new Set(existing.map((lead) => lead.domain).filter(Boolean));
  const seenPlaces = new Set<string>();
  const seenDomains = new Set<string>();
  const created: LeadDocument[] = [];
  let duplicates = 0;

  for (const business of eligibleBusinesses) {
    const domain = domainFromWebsite(business.website);
    if (
      existingPlaces.has(business.placeId) ||
      (domain && existingDomains.has(domain)) ||
      seenPlaces.has(business.placeId) ||
      (domain && seenDomains.has(domain))
    ) {
      duplicates += 1;
      continue;
    }

    seenPlaces.add(business.placeId);
    if (domain) seenDomains.add(domain);
    try {
      const lead = await Lead.create({
        ...business,
        city: business.city ?? input.city,
        niche: input.niche.name,
        domain,
        source: "openstreetmap",
        emailStatus: "unverified",
        needSignals: business.website
          ? []
          : [
              {
                key: "no_website",
                value: true,
                evidence: "No public website was listed.",
              },
            ],
        score: business.website
          ? 0
          : Math.min(100, input.niche.scoreWeights.missingCoreFeature),
        status: "new",
      });
      created.push(lead);
    } catch (error) {
      if (isDuplicateKeyError(error)) duplicates += 1;
      else throw error;
    }
  }

  return {
    searched: discovery.businesses.length,
    imported: created.length,
    duplicates,
    excluded,
    searchedLocation: discovery.searchedLocation,
    leads: created,
  };
}

export async function findBacklogForTarget(input: {
  niche: string;
  city: string;
  country: string;
  limit: number;
}) {
  const cityPattern = new RegExp(`^${escapeRegex(input.city)}$`, "i");
  return Lead.find({
    niche: new RegExp(`^${escapeRegex(input.niche)}$`, "i"),
    country: new RegExp(`^${escapeRegex(input.country)}$`, "i"),
    city: cityPattern,
    status: { $in: ["new", "qualified"] },
    enrichedAt: { $exists: false },
  })
    .sort({ createdAt: 1 })
    .limit(input.limit);
}
