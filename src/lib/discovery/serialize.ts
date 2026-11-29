import type { NicheDocument } from "@/models/Niche";
import type { SearchProfileDocument } from "@/models/SearchProfile";
import type { NicheDTO, SearchProfileDTO } from "@/lib/discovery/types";

export function serializeNiche(niche: NicheDocument): NicheDTO {
  return {
    _id: niche._id.toString(),
    name: niche.name,
    slug: niche.slug,
    placesSearchTerms: [...niche.placesSearchTerms],
    osmTagFilters: [...niche.osmTagFilters],
    needSignalRules: niche.needSignalRules.map((rule) => ({
      key: rule.key,
      label: rule.label,
      terms: [...rule.terms],
    })),
    knownToolsToDetect: [...niche.knownToolsToDetect],
    pitchAngles: [...niche.pitchAngles],
    scoreWeights: {
      missingCoreFeature: niche.scoreWeights.missingCoreFeature,
      outdatedOrUnfriendlySite: niche.scoreWeights.outdatedOrUnfriendlySite,
      reviewComplaints: niche.scoreWeights.reviewComplaints,
      verifiedNamedContact: niche.scoreWeights.verifiedNamedContact,
      verifiedGenericEmail: niche.scoreWeights.verifiedGenericEmail,
      smallIndependentBusiness: niche.scoreWeights.smallIndependentBusiness,
    },
    active: niche.active,
    isPreset: niche.isPreset,
  };
}

export function serializeSearchProfile(profile: SearchProfileDocument): SearchProfileDTO {
  return {
    _id: profile._id.toString(),
    name: profile.name,
    nicheIds: profile.nicheIds.map(String),
    cities: [...profile.cities],
    country: profile.country,
    active: profile.active,
    lastRunAt: profile.lastRunAt?.toISOString(),
    nextNicheIndex: profile.nextNicheIndex,
    nextCityIndex: profile.nextCityIndex,
  };
}
