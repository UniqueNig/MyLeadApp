// Owner-recorded permission to email a specific address. A technically valid,
// publicly listed address is NOT permission; this record captures how the owner
// obtained it. Client-safe (no server imports).

export const PERMISSION_BASES = [
  "consent",
  "inbound_request",
  "existing_client",
] as const;

export type PermissionBasis = (typeof PERMISSION_BASES)[number];

export const PERMISSION_BASIS_LABELS: Record<PermissionBasis, string> = {
  consent: "They agreed to receive email from me",
  inbound_request: "They contacted me and asked for information",
  existing_client: "Current or past client relationship",
};

export type ContactPermissionRecord = {
  email: string;
  basis: PermissionBasis;
  evidence: string;
  recordedAt: Date | string;
};

/** Permission only counts for the exact address it was recorded for. */
export function hasContactPermission(lead: {
  email?: string;
  contactPermission?: Pick<ContactPermissionRecord, "email"> | null;
}) {
  return Boolean(
    lead.email &&
    lead.contactPermission?.email &&
    lead.contactPermission.email.toLowerCase() === lead.email.toLowerCase(),
  );
}

export const PERMISSION_REQUIRED_MESSAGE =
  "Record how you obtained permission to email this address before approving or sending.";

/**
 * The owner's chosen rule for when approval alone may send an email.
 * Every email still carries the opt-out line and unsubscribe link, and the
 * suppression list always applies.
 */
export const OUTREACH_BASES = [
  "consent_required",
  "published_business_inboxes",
  "all_published",
] as const;

export type OutreachBasis = (typeof OUTREACH_BASES)[number];

export const OUTREACH_BASIS_LABELS: Record<OutreachBasis, string> = {
  consent_required: "Recorded permission required for every email",
  published_business_inboxes:
    "Approval is enough for published business inboxes (info@, contact@)",
  all_published: "Approval is enough for any published email address",
};

type SendableLead = {
  email?: string;
  emailSourceUrl?: string;
  emailType?: "generic" | "personal";
  contactPermission?: Pick<ContactPermissionRecord, "email"> | null;
};

/** Whether approval may send to this lead under the owner's outreach rule. */
export function isOutreachAllowed(lead: SendableLead, basis: OutreachBasis | undefined) {
  if (hasContactPermission(lead)) return true;
  if (!lead.email || !lead.emailSourceUrl) return false;
  if (basis === "all_published") return true;
  if (basis === "published_business_inboxes") return lead.emailType === "generic";
  return false;
}

export function outreachBlockedMessage(basis: OutreachBasis | undefined) {
  return basis === "published_business_inboxes"
    ? "This looks like a personal address. Record permission on the lead, or change the outreach rule in Settings."
    : PERMISSION_REQUIRED_MESSAGE;
}
