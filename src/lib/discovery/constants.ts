import type { ScoreWeights } from "@/lib/discovery/types";

export const DEFAULT_SCORE_WEIGHTS: ScoreWeights = {
  missingCoreFeature: 35,
  outdatedOrUnfriendlySite: 20,
  reviewComplaints: 15,
  verifiedNamedContact: 15,
  verifiedGenericEmail: 8,
  smallIndependentBusiness: 10,
};

export const DEFAULT_OSM_NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
export const DEFAULT_OSM_PHOTON_URL = "https://photon.komoot.io/api/";
export const DEFAULT_OSM_OVERPASS_URL = "https://ovp.dresel.systems/api-af/interpreter";
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";
