import mongoose from "mongoose";

import {
  EMAIL_STATUSES,
  EMAIL_TYPES,
  LEAD_STATUSES,
  type LeadEmailStatus,
  type LeadEmailType,
  type LeadStatus,
} from "@/lib/leads/constants";
import {
  PERMISSION_BASES,
  type ContactPermissionRecord,
  type PermissionBasis,
} from "@/lib/compliance/permission";
import { WHATSAPP_STAGES, type WhatsappStage } from "@/lib/whatsapp/outreach";

type StoredContactPermission = ContactPermissionRecord & {
  basis: PermissionBasis;
  recordedAt: Date;
};

const ContactPermissionSchema = new mongoose.Schema<StoredContactPermission>(
  {
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    basis: { type: String, enum: PERMISSION_BASES, required: true },
    evidence: { type: String, required: true, trim: true, maxlength: 500 },
    recordedAt: { type: Date, required: true },
  },
  { _id: false },
);

type StoredWhatsappOutreach = {
  stage: WhatsappStage;
  openedAt?: Date;
  messagedAt?: Date;
  followUpDueAt?: Date;
  followedUpAt?: Date;
  respondedAt?: Date;
  messageText?: string;
  followUpText?: string;
  replyText?: string;
};

const WhatsappOutreachSchema = new mongoose.Schema<StoredWhatsappOutreach>(
  {
    stage: { type: String, enum: WHATSAPP_STAGES, required: true },
    openedAt: { type: Date },
    messagedAt: { type: Date },
    followUpDueAt: { type: Date },
    followedUpAt: { type: Date },
    respondedAt: { type: Date },
    messageText: { type: String, trim: true, maxlength: 2000 },
    followUpText: { type: String, trim: true, maxlength: 2000 },
    replyText: { type: String, trim: true, maxlength: 2000 },
  },
  { _id: false },
);

export type NeedSignal = {
  key: string;
  value: boolean;
  evidence?: string;
};

export interface LeadDocument extends mongoose.Document {
  companyName: string;
  website?: string;
  domain?: string;
  placeId?: string;
  niche?: string;
  address?: string;
  city?: string;
  country?: string;
  phone?: string;
  rating?: number;
  reviewCount?: number;
  contactName?: string;
  contactRole?: string;
  email?: string;
  emailType?: LeadEmailType;
  emailSourceUrl?: string;
  emailFoundAt?: Date;
  emailStatus: LeadEmailStatus;
  contactPermission?: StoredContactPermission;
  whatsappOutreach?: StoredWhatsappOutreach;
  needSignals: NeedSignal[];
  websiteSnapshot?: string;
  detectedTools: string[];
  /** Short lines quoted from the business's own website (tagline, headings). */
  siteHighlights: string[];
  /** Which version of website research produced needSignals (lib/enrichment/version.ts). */
  researchVersion?: number;
  source?: string;
  enrichedAt?: Date;
  score: number;
  status: LeadStatus;
  regionFlags: string[];
  nextActionAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const NeedSignalSchema = new mongoose.Schema<NeedSignal>(
  {
    key: { type: String, required: true, trim: true, maxlength: 100 },
    value: { type: Boolean, required: true },
    evidence: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false },
);

const LeadSchema = new mongoose.Schema<LeadDocument>(
  {
    companyName: { type: String, required: true, trim: true, maxlength: 160 },
    website: { type: String, trim: true, maxlength: 2048 },
    domain: { type: String, trim: true, lowercase: true },
    placeId: { type: String, trim: true },
    niche: { type: String, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 240 },
    city: { type: String, trim: true, maxlength: 120 },
    country: { type: String, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 60 },
    rating: { type: Number, min: 0, max: 5 },
    reviewCount: { type: Number, min: 0 },
    contactName: { type: String, trim: true, maxlength: 120 },
    contactRole: { type: String, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    emailType: { type: String, enum: EMAIL_TYPES },
    emailSourceUrl: { type: String, trim: true, maxlength: 2048 },
    emailFoundAt: { type: Date },
    emailStatus: {
      type: String,
      enum: EMAIL_STATUSES,
      default: "unverified",
      required: true,
    },
    contactPermission: { type: ContactPermissionSchema },
    whatsappOutreach: { type: WhatsappOutreachSchema },
    needSignals: { type: [NeedSignalSchema], default: [] },
    websiteSnapshot: { type: String, maxlength: 4000 },
    detectedTools: { type: [String], default: [] },
    siteHighlights: { type: [String], default: [] },
    researchVersion: { type: Number, min: 0 },
    source: { type: String, trim: true, maxlength: 80 },
    enrichedAt: { type: Date },
    score: { type: Number, min: 0, max: 100, default: 0, required: true },
    status: {
      type: String,
      enum: LEAD_STATUSES,
      default: "new",
      required: true,
    },
    regionFlags: { type: [String], default: [] },
    nextActionAt: { type: Date },
    notes: { type: String, trim: true, maxlength: 4000 },
  },
  { timestamps: true },
);

LeadSchema.index(
  { domain: 1 },
  { unique: true, sparse: true, name: "lead_domain_unique" },
);
LeadSchema.index(
  { placeId: 1 },
  { unique: true, sparse: true, name: "lead_place_id_unique" },
);
LeadSchema.index({ status: 1, createdAt: -1 });
LeadSchema.index({ score: -1 });
LeadSchema.index({ email: 1 });
LeadSchema.index({ nextActionAt: 1 });

export const Lead =
  (mongoose.models.Lead as mongoose.Model<LeadDocument> | undefined) ??
  mongoose.model<LeadDocument>("Lead", LeadSchema);
