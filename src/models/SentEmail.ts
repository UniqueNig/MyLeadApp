import mongoose from "mongoose";

export const SENT_EMAIL_STATUSES = [
  "sending",
  "retrying",
  "sent",
  "delivered",
  "bounced",
  "complained",
  "failed",
] as const;
export type SentEmailStatus = (typeof SENT_EMAIL_STATUSES)[number];

export interface SentEmailDocument extends mongoose.Document {
  leadId: mongoose.Types.ObjectId;
  draftId: mongoose.Types.ObjectId;
  sequenceStep: number;
  resendId?: string;
  idempotencyKey: string;
  to: string;
  subject: string;
  status: SentEmailStatus;
  attempts: number;
  lastAttemptAt?: Date;
  nextAttemptAt?: Date;
  sentAt?: Date;
  deliveredAt?: Date;
  bouncedAt?: Date;
  complainedAt?: Date;
  repliedAt?: Date;
  replySnippet?: string;
  replyFrom?: string;
  replySubject?: string;
  lastReplyAt?: Date;
  unsubscribedAt?: Date;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SentEmailSchema = new mongoose.Schema<SentEmailDocument>(
  {
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", required: true },
    draftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EmailDraft",
      required: true,
      unique: true,
    },
    sequenceStep: { type: Number, min: 0, max: 2, required: true },
    resendId: { type: String, trim: true, maxlength: 120 },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 256,
      required: true,
      unique: true,
    },
    to: { type: String, trim: true, lowercase: true, maxlength: 254, required: true },
    subject: { type: String, trim: true, maxlength: 120, required: true },
    status: {
      type: String,
      enum: SENT_EMAIL_STATUSES,
      default: "sending",
      required: true,
    },
    attempts: { type: Number, min: 0, default: 0, required: true },
    lastAttemptAt: { type: Date },
    nextAttemptAt: { type: Date },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    bouncedAt: { type: Date },
    complainedAt: { type: Date },
    repliedAt: { type: Date },
    replySnippet: { type: String, trim: true, maxlength: 4000 },
    replyFrom: { type: String, trim: true, lowercase: true, maxlength: 254 },
    replySubject: { type: String, trim: true, maxlength: 300 },
    lastReplyAt: { type: Date },
    unsubscribedAt: { type: Date },
    error: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

SentEmailSchema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
SentEmailSchema.index({ sentAt: -1 });
SentEmailSchema.index({ lastReplyAt: -1 });
SentEmailSchema.index({ to: 1, sentAt: -1 });
SentEmailSchema.index({ leadId: 1, sequenceStep: 1, sentAt: -1 });
SentEmailSchema.index({ sequenceStep: 1, sentAt: -1 });
SentEmailSchema.index(
  { resendId: 1 },
  { unique: true, sparse: true, name: "sent_email_resend_id_unique" },
);

export const SentEmail =
  (mongoose.models.SentEmail as mongoose.Model<SentEmailDocument> | undefined) ??
  mongoose.model<SentEmailDocument>("SentEmail", SentEmailSchema);
