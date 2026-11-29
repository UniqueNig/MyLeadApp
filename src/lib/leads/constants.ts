export const LEAD_STATUSES = [
  "new",
  "qualified",
  "drafted",
  "approved",
  "sent",
  "replied",
  "interested",
  "not_interested",
  "meeting_booked",
  "won",
  "lost",
  "unsubscribed",
  "bounced",
  "invalid",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const EMAIL_STATUSES = ["unverified", "valid", "risky", "invalid"] as const;

export type LeadEmailStatus = (typeof EMAIL_STATUSES)[number];

export const EMAIL_TYPES = ["generic", "personal"] as const;

export type LeadEmailType = (typeof EMAIL_TYPES)[number];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  qualified: "Qualified",
  drafted: "Drafted",
  approved: "Approved",
  sent: "Sent",
  replied: "Replied",
  interested: "Interested",
  not_interested: "Not interested",
  meeting_booked: "Meeting booked",
  won: "Won",
  lost: "Lost",
  unsubscribed: "Unsubscribed",
  bounced: "Bounced",
  invalid: "Invalid",
};

export const EMAIL_STATUS_LABELS: Record<LeadEmailStatus, string> = {
  unverified: "Unverified",
  valid: "Valid",
  risky: "Risky",
  invalid: "Invalid",
};
