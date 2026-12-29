import mongoose from "mongoose";

export const DRAFT_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "scheduled",
  "sent",
  "failed",
] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

export interface EmailDraftDocument extends Omit<mongoose.Document, "model"> {
  leadId: mongoose.Types.ObjectId;
  sequenceStep: number;
  version: number;
  subject: string;
  body: string;
  personalizationNote: string;
  /** Which research finding the email is about (needSignal key), for re-checks. */
  findingKey?: string;
  model: string;
  status: DraftStatus;
  editedByOwner: boolean;
  generatedAt: Date;
  approvedAt?: Date;
  rejectedAt?: Date;
  rejectionReason?: string;
  scheduledFor?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const EmailDraftSchema = new mongoose.Schema<EmailDraftDocument>(
  {
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      required: true,
    },
    sequenceStep: { type: Number, min: 0, max: 2, default: 0, required: true },
    version: { type: Number, min: 1, default: 1, required: true },
    subject: { type: String, trim: true, maxlength: 120, required: true },
    body: { type: String, trim: true, maxlength: 4000, required: true },
    personalizationNote: { type: String, trim: true, maxlength: 500, required: true },
    findingKey: { type: String, trim: true, maxlength: 80 },
    model: { type: String, trim: true, maxlength: 120, required: true },
    status: { type: String, enum: DRAFT_STATUSES, default: "pending", required: true },
    editedByOwner: { type: Boolean, default: false, required: true },
    generatedAt: { type: Date, default: Date.now, required: true },
    approvedAt: { type: Date },
    rejectedAt: { type: Date },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    scheduledFor: { type: Date },
  },
  { timestamps: true },
);

EmailDraftSchema.index(
  { leadId: 1, sequenceStep: 1, version: 1 },
  { unique: true, name: "email_draft_version_unique" },
);
EmailDraftSchema.index(
  { leadId: 1, sequenceStep: 1 },
  {
    unique: true,
    name: "email_draft_one_active_initial",
    partialFilterExpression: {
      status: { $in: ["pending", "approved", "scheduled", "sent"] },
    },
  },
);
EmailDraftSchema.index({ status: 1, createdAt: -1 });

export const EmailDraft =
  (mongoose.models.EmailDraft as mongoose.Model<EmailDraftDocument> | undefined) ??
  mongoose.model<EmailDraftDocument>("EmailDraft", EmailDraftSchema);
