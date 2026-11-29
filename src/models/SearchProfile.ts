import mongoose from "mongoose";

export interface SearchProfileDocument extends mongoose.Document {
  name: string;
  nicheIds: mongoose.Types.ObjectId[];
  cities: string[];
  country: string;
  active: boolean;
  lastRunAt?: Date;
  nextNicheIndex: number;
  nextCityIndex: number;
  createdAt: Date;
  updatedAt: Date;
}

const SearchProfileSchema = new mongoose.Schema<SearchProfileDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    nicheIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Niche", required: true }],
    cities: {
      type: [String],
      required: true,
      validate: (value: string[]) => value.length > 0,
    },
    country: { type: String, required: true, trim: true, maxlength: 120 },
    active: { type: Boolean, default: true, required: true },
    lastRunAt: { type: Date },
    nextNicheIndex: { type: Number, default: 0, min: 0 },
    nextCityIndex: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

SearchProfileSchema.index({ active: 1, name: 1 });

export const SearchProfile =
  (mongoose.models.SearchProfile as mongoose.Model<SearchProfileDocument> | undefined) ??
  mongoose.model<SearchProfileDocument>("SearchProfile", SearchProfileSchema);
