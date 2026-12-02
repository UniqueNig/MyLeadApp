import mongoose from "mongoose";

// Map listings Fieldnote removed automatically because they had no way to be
// contacted. Discovery skips these so the same places don't come back.
export interface DismissedPlaceDocument extends mongoose.Document {
  placeId: string;
  companyName: string;
  reason: "unreachable";
  dismissedAt: Date;
}

const DismissedPlaceSchema = new mongoose.Schema<DismissedPlaceDocument>({
  placeId: { type: String, required: true, trim: true, maxlength: 120 },
  companyName: { type: String, trim: true, maxlength: 160 },
  reason: { type: String, enum: ["unreachable"], default: "unreachable", required: true },
  dismissedAt: { type: Date, required: true },
});

DismissedPlaceSchema.index(
  { placeId: 1 },
  { unique: true, name: "dismissed_place_unique" },
);

export const DismissedPlace =
  (mongoose.models.DismissedPlace as
    mongoose.Model<DismissedPlaceDocument> | undefined) ??
  mongoose.model<DismissedPlaceDocument>("DismissedPlace", DismissedPlaceSchema);
