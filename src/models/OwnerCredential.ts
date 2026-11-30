import mongoose from "mongoose";

export interface OwnerCredentialDocument extends mongoose.Document {
  key: "owner";
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
}

const OwnerCredentialSchema = new mongoose.Schema<OwnerCredentialDocument>(
  {
    key: {
      type: String,
      enum: ["owner"],
      default: "owner",
      required: true,
      unique: true,
    },
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true, collection: "owner_credentials" },
);

export const OwnerCredential =
  (mongoose.models.OwnerCredential as
    mongoose.Model<OwnerCredentialDocument> | undefined) ??
  mongoose.model<OwnerCredentialDocument>("OwnerCredential", OwnerCredentialSchema);
