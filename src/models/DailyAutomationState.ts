import mongoose from "mongoose";

import { NO_DRAFT_REASONS, type NoDraftReasonCounts } from "@/lib/automation/outcomes";

const NoDraftReasonsSchema = new mongoose.Schema<NoDraftReasonCounts>(
  Object.fromEntries(
    NO_DRAFT_REASONS.map((reason) => [reason, { type: Number, min: 0 }]),
  ),
  { _id: false },
);

export type AutomationOutcome = "completed" | "skipped" | "failed";
export type SummaryEmailStatus = "sent" | "not_configured" | "failed";

export interface DailyAutomationStateDocument extends mongoose.Document {
  key: "daily" | "refill";
  lockId?: string;
  lockUntil?: Date;
  lastRunDay?: string;
  lastRunAt?: Date;
  /** Next turn of the worldwide rotation. Kept on the "daily" record. */
  worldTurn?: number;
  lastOutcome?: AutomationOutcome;
  lastSummary?: {
    profileName?: string;
    /** What was searched, such as "Clinics and dental in Toronto, Canada". */
    targets?: string[];
    searched: number;
    imported: number;
    enriched: number;
    verified: number;
    draftsCreated: number;
    followUpsCreated: number;
    approvedWaiting: number;
    whatsappReady?: number;
    replies: number;
    bounces: number;
    summaryEmailStatus: SummaryEmailStatus;
    summaryEmailError?: string;
    failedLeads: number;
    removedLeads?: number;
    noDraftReasons?: NoDraftReasonCounts;
    pendingBefore: number;
    pendingAfter: number;
    skippedReason?: string;
  };
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DailyAutomationStateSchema = new mongoose.Schema<DailyAutomationStateDocument>(
  {
    key: {
      type: String,
      enum: ["daily", "refill"],
      default: "daily",
      required: true,
      unique: true,
    },
    lockId: { type: String },
    lockUntil: { type: Date },
    lastRunDay: { type: String },
    lastRunAt: { type: Date },
    worldTurn: { type: Number, min: 0 },
    lastOutcome: { type: String, enum: ["completed", "skipped", "failed"] },
    lastSummary: {
      profileName: { type: String, trim: true, maxlength: 80 },
      targets: { type: [String], default: undefined },
      searched: { type: Number, min: 0, default: 0 },
      imported: { type: Number, min: 0, default: 0 },
      enriched: { type: Number, min: 0, default: 0 },
      verified: { type: Number, min: 0, default: 0 },
      draftsCreated: { type: Number, min: 0, default: 0 },
      followUpsCreated: { type: Number, min: 0, default: 0 },
      approvedWaiting: { type: Number, min: 0, default: 0 },
      whatsappReady: { type: Number, min: 0, default: 0 },
      replies: { type: Number, min: 0, default: 0 },
      bounces: { type: Number, min: 0, default: 0 },
      summaryEmailStatus: {
        type: String,
        enum: ["sent", "not_configured", "failed"],
        default: "not_configured",
      },
      summaryEmailError: { type: String, trim: true, maxlength: 240 },
      failedLeads: { type: Number, min: 0, default: 0 },
      removedLeads: { type: Number, min: 0, default: 0 },
      noDraftReasons: { type: NoDraftReasonsSchema },
      pendingBefore: { type: Number, min: 0, default: 0 },
      pendingAfter: { type: Number, min: 0, default: 0 },
      skippedReason: { type: String, trim: true, maxlength: 240 },
    },
    lastError: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

export const DailyAutomationState =
  (mongoose.models.DailyAutomationState as
    mongoose.Model<DailyAutomationStateDocument> | undefined) ??
  mongoose.model<DailyAutomationStateDocument>(
    "DailyAutomationState",
    DailyAutomationStateSchema,
  );
