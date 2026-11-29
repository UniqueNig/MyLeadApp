import mongoose from "mongoose";

export interface UnsubscribeTokenDocument extends mongoose.Document {
  tokenHash: string;
  leadId: mongoose.Types.ObjectId;
  email: string;
  domain?: string;
  createdAt: Date;
  consumedAt?: Date;
}

const UnsubscribeTokenSchema = new mongoose.Schema<UnsubscribeTokenDocument>(
  {
    tokenHash: { type: String, required: true, unique: true, select: false },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      required: true,
      index: true,
    },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    domain: { type: String, trim: true, lowercase: true, maxlength: 253 },
    consumedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const UnsubscribeToken =
  (mongoose.models.UnsubscribeToken as
    mongoose.Model<UnsubscribeTokenDocument> | undefined) ??
  mongoose.model<UnsubscribeTokenDocument>("UnsubscribeToken", UnsubscribeTokenSchema);
