import mongoose from "mongoose";

import type { NeedSignalRule, ScoreWeights } from "@/lib/discovery/types";

export interface NicheDocument extends mongoose.Document {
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
  createdAt: Date;
  updatedAt: Date;
}

const NeedSignalRuleSchema = new mongoose.Schema<NeedSignalRule>(
  {
    key: { type: String, required: true, trim: true, maxlength: 50 },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    terms: { type: [String], required: true, maxlength: 12 },
  },
  { _id: false },
);

const ScoreWeightsSchema = new mongoose.Schema<ScoreWeights>(
  {
    missingCoreFeature: { type: Number, min: 0, max: 100, default: 35 },
    outdatedOrUnfriendlySite: { type: Number, min: 0, max: 100, default: 20 },
    reviewComplaints: { type: Number, min: 0, max: 100, default: 15 },
    verifiedNamedContact: { type: Number, min: 0, max: 100, default: 15 },
    verifiedGenericEmail: { type: Number, min: 0, max: 100, default: 8 },
    smallIndependentBusiness: { type: Number, min: 0, max: 100, default: 10 },
  },
  { _id: false },
);

const NicheSchema = new mongoose.Schema<NicheDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
    placesSearchTerms: { type: [String], default: [] },
    osmTagFilters: { type: [String], default: [] },
    needSignalRules: { type: [NeedSignalRuleSchema], default: [] },
    knownToolsToDetect: { type: [String], default: [] },
    pitchAngles: { type: [String], default: [] },
    scoreWeights: { type: ScoreWeightsSchema, default: () => ({}) },
    active: { type: Boolean, default: true, required: true },
    isPreset: { type: Boolean, default: false, required: true },
  },
  { timestamps: true },
);

NicheSchema.index({ slug: 1 }, { unique: true, name: "niche_slug_unique" });
NicheSchema.index({ active: 1, name: 1 });

export const Niche =
  (mongoose.models.Niche as mongoose.Model<NicheDocument> | undefined) ??
  mongoose.model<NicheDocument>("Niche", NicheSchema);
