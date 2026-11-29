import mongoose from "mongoose";

export const SUPPRESSION_TYPES = ["email", "domain"] as const;
export type SuppressionType = (typeof SUPPRESSION_TYPES)[number];

export const SUPPRESSION_REASONS = ["manual", "opt_out", "bounce", "complaint"] as const;
export type SuppressionReason = (typeof SUPPRESSION_REASONS)[number];

export interface SuppressionDocument extends mongoose.Document {
  type: SuppressionType;
  value: string;
  normalizedValue: string;
  reason: SuppressionReason;
  leadId?: mongoose.Types.ObjectId;
  addedAt: Date;
}

const SuppressionSchema = new mongoose.Schema<SuppressionDocument>(
  {
    type: { type: String, enum: SUPPRESSION_TYPES, required: true },
    value: { type: String, required: true, trim: true, maxlength: 254 },
    normalizedValue: { type: String, required: true, trim: true, lowercase: true },
    reason: {
      type: String,
      enum: SUPPRESSION_REASONS,
      default: "manual",
      required: true,
    },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead" },
    addedAt: { type: Date, default: Date.now, required: true },
  },
  { timestamps: false },
);

SuppressionSchema.index(
  { type: 1, normalizedValue: 1 },
  { unique: true, name: "suppression_type_value_unique" },
);
SuppressionSchema.index({ addedAt: -1 });

export const Suppression =
  (mongoose.models.Suppression as mongoose.Model<SuppressionDocument> | undefined) ??
  mongoose.model<SuppressionDocument>("Suppression", SuppressionSchema);
