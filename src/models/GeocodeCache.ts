import mongoose from "mongoose";

export interface GeocodeCacheDocument extends mongoose.Document {
  key: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  displayName: string;
  cachedAt: Date;
}

const GeocodeCacheSchema = new mongoose.Schema<GeocodeCacheDocument>(
  {
    key: { type: String, required: true, unique: true, trim: true },
    city: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    displayName: { type: String, required: true, maxlength: 500 },
    cachedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false },
);

GeocodeCacheSchema.index({ cachedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const GeocodeCache =
  (mongoose.models.GeocodeCache as mongoose.Model<GeocodeCacheDocument> | undefined) ??
  mongoose.model<GeocodeCacheDocument>("GeocodeCache", GeocodeCacheSchema);
