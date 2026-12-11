import mongoose from "mongoose";

import { OUTREACH_BASES, type OutreachBasis } from "@/lib/compliance/permission";

export type SampleProject = {
  name: string;
  description?: string;
  url?: string;
};

export interface WorkspaceSettingsDocument extends mongoose.Document {
  key: "owner";
  senderName: string;
  senderRole: string;
  senderBio: string;
  portfolioUrl: string;
  techStack: string[];
  sampleProjects: SampleProject[];
  offerDescription: string;
  pricingNotes?: string;
  postalAddress: string;
  scoreThreshold: number;
  replyToEmail: string;
  dailyCap: number;
  sendWindowStart: string;
  sendWindowEnd: string;
  timeZone: string;
  followUpsEnabled: boolean;
  searchWorldwide: boolean;
  outreachBasis: OutreachBasis;
  createdAt: Date;
  updatedAt: Date;
}

const SampleProjectSchema = new mongoose.Schema<SampleProject>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500 },
    url: { type: String, trim: true, maxlength: 2048 },
  },
  { _id: false },
);

const WorkspaceSettingsSchema = new mongoose.Schema<WorkspaceSettingsDocument>(
  {
    key: {
      type: String,
      enum: ["owner"],
      default: "owner",
      required: true,
      unique: true,
    },
    senderName: { type: String, trim: true, maxlength: 120, default: "" },
    senderRole: { type: String, trim: true, maxlength: 120, default: "" },
    senderBio: { type: String, trim: true, maxlength: 1000, default: "" },
    portfolioUrl: { type: String, trim: true, maxlength: 2048, default: "" },
    techStack: { type: [String], default: [] },
    sampleProjects: { type: [SampleProjectSchema], default: [] },
    offerDescription: { type: String, trim: true, maxlength: 1000, default: "" },
    pricingNotes: { type: String, trim: true, maxlength: 500, default: "" },
    postalAddress: { type: String, trim: true, maxlength: 500, default: "" },
    scoreThreshold: { type: Number, min: 0, max: 100, default: 40 },
    replyToEmail: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
      default: "",
    },
    dailyCap: { type: Number, min: 1, max: 100, default: 20 },
    sendWindowStart: {
      type: String,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
      default: "09:00",
    },
    sendWindowEnd: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, default: "16:00" },
    timeZone: { type: String, trim: true, maxlength: 80, default: "Africa/Lagos" },
    followUpsEnabled: { type: Boolean, default: false },
    searchWorldwide: { type: Boolean, default: true },
    outreachBasis: {
      type: String,
      enum: OUTREACH_BASES,
      default: "consent_required",
    },
  },
  { timestamps: true },
);

export const WorkspaceSettings =
  (mongoose.models.WorkspaceSettings as
    mongoose.Model<WorkspaceSettingsDocument> | undefined) ??
  mongoose.model<WorkspaceSettingsDocument>("WorkspaceSettings", WorkspaceSettingsSchema);
