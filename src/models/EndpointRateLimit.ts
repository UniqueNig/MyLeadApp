import mongoose from "mongoose";

interface EndpointRateLimitDocument extends Omit<mongoose.Document, "_id"> {
  _id: string;
  count: number;
  expiresAt: Date;
}

const EndpointRateLimitSchema = new mongoose.Schema<EndpointRateLimitDocument>(
  {
    _id: { type: String, required: true },
    count: { type: Number, required: true, min: 1 },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false, collection: "endpoint_rate_limits" },
);

EndpointRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const EndpointRateLimit =
  (mongoose.models.EndpointRateLimit as
    mongoose.Model<EndpointRateLimitDocument> | undefined) ??
  mongoose.model<EndpointRateLimitDocument>("EndpointRateLimit", EndpointRateLimitSchema);
