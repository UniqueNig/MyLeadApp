import { z } from "zod";

import { DEFAULT_SCORE_WEIGHTS } from "@/lib/discovery/constants";

const shortText = (limit: number) => z.string().trim().min(1).max(limit);
const stringList = (itemLimit: number, listLimit: number) =>
  z.array(shortText(itemLimit)).max(listLimit);

const scoreWeightsSchema = z
  .object({
    missingCoreFeature: z.number().int().min(0).max(100),
    outdatedOrUnfriendlySite: z.number().int().min(0).max(100),
    reviewComplaints: z.number().int().min(0).max(100),
    verifiedNamedContact: z.number().int().min(0).max(100),
    verifiedGenericEmail: z.number().int().min(0).max(100),
    smallIndependentBusiness: z.number().int().min(0).max(100),
  })
  .default(DEFAULT_SCORE_WEIGHTS);

export const nicheInputSchema = z
  .object({
    name: shortText(80).refine(
      (value) => /[a-z0-9]/i.test(value),
      "Use a name with at least one letter or number.",
    ),
    placesSearchTerms: stringList(120, 12),
    osmTagFilters: z
      .array(
        z
          .string()
          .trim()
          .regex(
            /^[a-zA-Z][a-zA-Z0-9:_-]{0,79}=[a-zA-Z0-9:_-]{1,100}$/,
            "Use one OpenStreetMap tag per line, such as amenity=clinic.",
          ),
      )
      .min(1, "Add at least one OpenStreetMap tag filter.")
      .max(20),
    needSignalRules: z
      .array(
        z
          .object({
            key: z
              .string()
              .trim()
              .regex(/^[a-z][a-z0-9_]{0,49}$/),
            label: shortText(100),
            terms: stringList(80, 12),
          })
          .strict(),
      )
      .max(12),
    knownToolsToDetect: stringList(80, 30),
    pitchAngles: stringList(180, 12),
    scoreWeights: scoreWeightsSchema,
    active: z.boolean().default(true),
  })
  .strict();

export const searchProfileInputSchema = z
  .object({
    name: shortText(80),
    nicheIds: z
      .array(z.string().regex(/^[a-f\d]{24}$/i))
      .min(1)
      .max(20),
    cities: stringList(120, 30).min(1),
    country: shortText(120),
    active: z.boolean().default(true),
  })
  .strict();

export const discoverySearchSchema = z
  .object({
    nicheId: z.string().regex(/^[a-f\d]{24}$/i),
    city: shortText(120),
    country: shortText(120),
    maxResults: z.number().int().min(1).max(50).default(20),
    profileId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
  })
  .strict();

export type NicheInput = z.infer<typeof nicheInputSchema>;
export type SearchProfileInput = z.infer<typeof searchProfileInputSchema>;
export type DiscoverySearchInput = z.infer<typeof discoverySearchSchema>;
