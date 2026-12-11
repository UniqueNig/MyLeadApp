export type NeedSignalRule = {
  key: string;
  label: string;
  terms: string[];
};

export type ScoreWeights = {
  missingCoreFeature: number;
  outdatedOrUnfriendlySite: number;
  reviewComplaints: number;
  verifiedNamedContact: number;
  verifiedGenericEmail: number;
  smallIndependentBusiness: number;
};

export type NicheDTO = {
  _id: string;
  name: string;
  slug: string;
  placesSearchTerms: string[];
  osmTagFilters: string[];
  needSignalRules: NeedSignalRule[];
  knownToolsToDetect: string[];
  pitchAngles: string[];
  scoreWeights: ScoreWeights;
  active: boolean;
  isPreset: boolean;
};

export type SearchProfileDTO = {
  _id: string;
  name: string;
  nicheIds: string[];
  cities: string[];
  country: string;
  active: boolean;
  lastRunAt?: string;
  nextNicheIndex: number;
  nextCityIndex: number;
};

export type DiscoveredBusiness = {
  placeId: string;
  companyName: string;
  website?: string;
  email?: string;
  emailSourceUrl?: string;
  address?: string;
  city?: string;
  country: string;
  phone?: string;
  /** A branch of a known chain. Head office picks its suppliers, so it ranks last. */
  isChain?: boolean;
};
