import mongoose from "mongoose";

export type BusinessExclusionType = "name" | "domain";

export interface BusinessExclusionDocument extends mongoose.Document {
  type: BusinessExclusionType;
  value: string;
  normalizedValue: string;
  createdAt: Date;
}

const BusinessExclusionSchema = new mongoose.Schema<BusinessExclusionDocument>(
  {
    type: { type: String, required: true, enum: ["name", "domain"] },
    value: { type: String, required: true, trim: true, maxlength: 180 },
    normalizedValue: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 180,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

BusinessExclusionSchema.index(
  { type: 1, normalizedValue: 1 },
  { unique: true, name: "business_exclusion_unique" },
);

export const BusinessExclusion =
  (mongoose.models.BusinessExclusion as
    mongoose.Model<BusinessExclusionDocument> | undefined) ??
  mongoose.model<BusinessExclusionDocument>("BusinessExclusion", BusinessExclusionSchema);
