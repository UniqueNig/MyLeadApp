import { BusinessExclusion } from "@/models/BusinessExclusion";
import { DismissedPlace } from "@/models/DismissedPlace";
import { Lead } from "@/models/Lead";
import type { LeadDocument } from "@/models/Lead";
import type { NicheDocument } from "@/models/Niche";
import { contactRank, searchOpenStreetMap } from "@/lib/discovery/osm";
import { emailTypeFor } from "@/lib/enrichment/analyze";
import { isDuplicateKeyError } from "@/lib/leads/errors";
import { domainFromWebsite, escapeRegex } from "@/lib/leads/normalize";

export async function discoverAndImportBusinesses(input: {
  niche: NicheDocument;
  city: string;
  country: string;
  /** Most new leads to save. Businesses already saved don't use up this number. */
  maxResults: number;
  point?: { latitude: number; longitude: number };
  /** Leave out chains, and listings with no email, website, or phone. */
  prospectsOnly?: boolean;
}) {
  const discovery = await searchOpenStreetMap(
    input.niche,
    input.city,
    input.country,
    input.maxResults,
    input.point,
  );
  const exclusions = await BusinessExclusion.find().lean();
  // Places removed earlier as unreachable stay out, unless the listing now has
  // an email or website worth another look.
  const dismissed = new Set(
    (
      await DismissedPlace.find({
        placeId: { $in: discovery.businesses.map((business) => business.placeId) },
      })
        .select({ placeId: 1 })
        .lean()
    ).map((place) => place.placeId),
  );
  const eligibleBusinesses = discovery.businesses.filter((business) => {
    if (dismissed.has(business.placeId) && !business.email && !business.website) {
      return false;
    }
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
        }).select({ placeId: 1, domain: 1, website: 1, email: 1, phone: 1, address: 1 })
      : [];
  const existingByPlace = new Map(
    existing.filter((lead) => lead.placeId).map((lead) => [lead.placeId!, lead] as const),
  );
  const existingByDomain = new Map(
    existing.filter((lead) => lead.domain).map((lead) => [lead.domain!, lead] as const),
  );
  const seenPlaces = new Set<string>();
  const seenDomains = new Set<string>();
  const created: LeadDocument[] = [];
  const updatedLeads: LeadDocument[] = [];
  let duplicates = 0;

  for (const business of eligibleBusinesses) {
    const domain = domainFromWebsite(business.website);
    if (
      existingByPlace.has(business.placeId) ||
      (domain && existingByDomain.has(domain)) ||
      seenPlaces.has(business.placeId) ||
      (domain && seenDomains.has(domain))
    ) {
      const byPlace = existingByPlace.get(business.placeId);
      const byDomain = domain ? existingByDomain.get(domain) : undefined;
      const existingLead = byPlace ?? byDomain;
      if (existingLead) {
        const updates: Partial<LeadDocument> = {};
        if (!existingLead.email && business.email && business.emailSourceUrl) {
          updates.email = business.email;
          updates.emailSourceUrl = business.emailSourceUrl;
          updates.emailFoundAt = new Date();
          updates.emailStatus = "unverified";
          updates.emailType = emailTypeFor(business.email);
        }
        if (
          !existingLead.website &&
          business.website &&
          (!byDomain || byDomain._id.equals(existingLead._id))
        ) {
          updates.website = business.website;
          updates.domain = domain;
        }
        if (!existingLead.phone && business.phone) updates.phone = business.phone;
        if (!existingLead.address && business.address) updates.address = business.address;

        if (Object.keys(updates).length) {
          existingLead.set(updates);
          await existingLead.save();
          updatedLeads.push(existingLead);
        }
      }
      duplicates += 1;
      continue;
    }

    // Keep going after the limit, so saved leads still pick up new details.
    if (created.length >= input.maxResults) continue;
    if (input.prospectsOnly && contactRank(business) === 0) continue;

    seenPlaces.add(business.placeId);
    if (domain) seenDomains.add(domain);
    try {
      const lead = await Lead.create({
        ...business,
        city: business.city ?? input.city,
        niche: input.niche.name,
        domain,
        source: "openstreetmap",
        emailFoundAt: business.email ? new Date() : undefined,
        emailStatus: "unverified",
        emailType: business.email ? emailTypeFor(business.email) : undefined,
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
    updated: updatedLeads.length,
    duplicates,
    excluded,
    searchedLocation: discovery.searchedLocation,
    leads: created,
    updatedLeads,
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
