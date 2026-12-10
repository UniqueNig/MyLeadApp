// Why a lead processed by daily preparation did not produce a new draft.
// Kept free of server imports so client components can reuse the labels.

export const NO_DRAFT_REASONS = [
  "noWebsiteNoEmail",
  "noEmailOnWebsite",
  "researchFailed",
  "missingEmailSource",
  "emailCheckFailed",
  "suppressed",
  "needsPermission",
  "belowScore",
  "noResearchEvidence",
  "notEligible",
  "setupNeeded",
  "draftTooLong",
  "alreadyInQueue",
] as const;

export type NoDraftReason = (typeof NO_DRAFT_REASONS)[number];

export type NoDraftReasonCounts = Partial<Record<NoDraftReason, number>>;

export const NO_DRAFT_REASON_LABELS: Record<NoDraftReason, string> = {
  noWebsiteNoEmail: "No website or public email on the listing",
  noEmailOnWebsite: "Website checked, no public email published",
  researchFailed: "Website could not be researched (blocked or offline)",
  missingEmailSource: "Email has no recorded public source page",
  emailCheckFailed: "Email failed the technical check (risky or invalid)",
  suppressed: "Address or domain is on the suppression list",
  needsPermission: "Email needs their permission first (try WhatsApp)",
  belowScore: "Below your score threshold",
  noResearchEvidence: "No public observation to personalise with",
  notEligible: "Lead is past initial outreach",
  setupNeeded: "Settings or niche pitch angles incomplete",
  draftTooLong: "Draft broke the word-count rules (shorten your offer or signature)",
  alreadyInQueue: "Draft already waiting in the queue",
};

export function noDraftReasonEntries(counts: NoDraftReasonCounts | undefined) {
  if (!counts) return [];
  return NO_DRAFT_REASONS.flatMap((reason) => {
    const count = counts[reason] ?? 0;
    return count > 0 ? [{ reason, label: NO_DRAFT_REASON_LABELS[reason], count }] : [];
  });
}
