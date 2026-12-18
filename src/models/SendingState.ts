import mongoose from "mongoose";

export type SendingPauseReason = "manual" | "complaint" | "bounce_rate" | "configuration";

export interface SendingStateDocument extends mongoose.Document {
  key: "owner";
  paused: boolean;
  pauseReason?: SendingPauseReason;
  pausedAt?: Date;
  complaintReviewedAt?: Date;
  bounceRateReviewedAt?: Date;
  firstSentAt?: Date;
  /** Warm-up step earned early by healthy sending. */
  warmupLevel?: number;
  warmupLevelSince?: Date;
  lastSentAt?: Date;
  nextSendAt?: Date;
  lockId?: string;
  lockUntil?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SendingStateSchema = new mongoose.Schema<SendingStateDocument>(
  {
    key: {
      type: String,
      enum: ["owner"],
      default: "owner",
      required: true,
      unique: true,
    },
    paused: { type: Boolean, default: false, required: true },
    pauseReason: {
      type: String,
      enum: ["manual", "complaint", "bounce_rate", "configuration"],
    },
    pausedAt: { type: Date },
    complaintReviewedAt: { type: Date },
    bounceRateReviewedAt: { type: Date },
    firstSentAt: { type: Date },
    warmupLevel: { type: Number, min: 0, max: 4 },
    warmupLevelSince: { type: Date },
    lastSentAt: { type: Date },
    nextSendAt: { type: Date },
    lockId: { type: String },
    lockUntil: { type: Date },
    lastError: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

export const SendingState =
  (mongoose.models.SendingState as mongoose.Model<SendingStateDocument> | undefined) ??
  mongoose.model<SendingStateDocument>("SendingState", SendingStateSchema);
