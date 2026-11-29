import mongoose from "mongoose";

export interface WebhookEventDocument extends mongoose.Document {
  eventId: string;
  type: string;
  receivedAt: Date;
  processedAt?: Date;
  lockId?: string;
  lockUntil?: Date;
}

const WebhookEventSchema = new mongoose.Schema<WebhookEventDocument>(
  {
    eventId: { type: String, trim: true, maxlength: 200, required: true, unique: true },
    type: { type: String, trim: true, maxlength: 120, required: true },
    receivedAt: { type: Date, default: Date.now, required: true },
    processedAt: { type: Date },
    lockId: { type: String },
    lockUntil: { type: Date },
  },
  { timestamps: false },
);

export const WebhookEvent =
  (mongoose.models.WebhookEvent as mongoose.Model<WebhookEventDocument> | undefined) ??
  mongoose.model<WebhookEventDocument>("WebhookEvent", WebhookEventSchema);
