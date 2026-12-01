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
