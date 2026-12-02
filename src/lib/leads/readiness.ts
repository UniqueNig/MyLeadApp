// Contact readiness: separates "we found a business" from "we have a published,
// technically checked address" so leads without contact data are never mistaken
// for ready recipients. Client-safe (no server imports).

import {
  hasContactPermission,
  isOutreachAllowed,
  type OutreachBasis,
} from "@/lib/compliance/permission";
import type { LeadEmailStatus } from "@/lib/leads/constants";

export type ReadinessInput = {
  contactPermission?: { email: string } | null;
  website?: string;
  phone?: string;
  enrichedAt?: string | Date;
  email?: string;
  emailSourceUrl?: string;
  emailStatus: LeadEmailStatus;
  emailType?: "generic" | "personal";
};

export type ReadinessStage =
  | "no_contact"
  | "phone_only"
  | "needs_research"
  | "no_public_email"
  | "email_no_source"
  | "email_unchecked"
  | "email_failed"
  | "ready";

export const READINESS_LABELS: Record<ReadinessStage, string> = {
  no_contact: "No website, email, or phone listed",
  phone_only: "Phone only: try WhatsApp",
  needs_research: "Website not researched yet",
  no_public_email: "No public email on website",
  email_no_source: "Email source page missing",
  email_unchecked: "Email not checked yet",
  email_failed: "Email failed technical check",
  ready: "Email ready for a draft",
};

export type ReadinessStepState = "done" | "missing" | "pending" | "failed" | "na";

export type ReadinessStep = {
  key: "website" | "research" | "email" | "check" | "permission";
  label: string;
  state: ReadinessStepState;
  detail: string;
};

export function readinessStage(lead: ReadinessInput): ReadinessStage {
  if (!lead.email) {
    if (!lead.website) return lead.phone ? "phone_only" : "no_contact";
    return lead.enrichedAt ? "no_public_email" : "needs_research";
  }
  if (!lead.emailSourceUrl) return "email_no_source";
  if (lead.emailStatus === "valid") return "ready";
  if (lead.emailStatus === "unverified") return "email_unchecked";
  return "email_failed";
}

export function readinessSteps(
  lead: ReadinessInput,
  outreachBasis?: OutreachBasis,
): ReadinessStep[] {
  const recorded = hasContactPermission(lead);
  const allowedByRule = !recorded && isOutreachAllowed(lead, outreachBasis);
  const checkState: ReadinessStepState = !lead.email
    ? "na"
    : lead.emailStatus === "valid"
      ? "done"
      : lead.emailStatus === "unverified"
        ? "pending"
        : "failed";

  return [
    {
      key: "website",
      label: "Official website",
      state: lead.website ? "done" : "missing",
      detail: lead.website ? "Listed" : "Not listed",
    },
    {
      key: "research",
      label: "Website researched",
      state: !lead.website ? "na" : lead.enrichedAt ? "done" : "pending",
      detail: !lead.website ? "No site to check" : lead.enrichedAt ? "Done" : "Not yet",
    },
    {
      key: "email",
      label: "Published email",
      state: !lead.email ? "missing" : lead.emailSourceUrl ? "done" : "failed",
      detail: !lead.email
        ? "None found"
        : lead.emailSourceUrl
          ? "Found with source"
          : "No source page",
    },
    {
      key: "check",
      label: "Technical email check",
      state: checkState,
      detail: {
        na: "Needs an email",
        done: "Passed",
        pending: "Not run",
        failed: lead.emailStatus === "risky" ? "Risky" : "Invalid",
        missing: "",
      }[checkState],
    },
    {
      key: "permission",
      label: "Permission to contact",
      state: recorded || allowedByRule ? "done" : "missing",
      detail: recorded
        ? "Recorded"
        : allowedByRule
          ? "Allowed by your outreach rule"
          : "Not recorded",
    },
  ];
}

export const CONTACT_FILTERS = [
  "ready",
  "has_email",
  "website_no_email",
  "phone_only",
  "no_contact",
  "no_email",
] as const;
export type ContactFilter = (typeof CONTACT_FILTERS)[number];

export const CONTACT_FILTER_LABELS: Record<ContactFilter, string> = {
  ready: "Email ready for a draft",
  has_email: "Has a published email",
  website_no_email: "Website, no email yet (research it)",
  phone_only: "Phone, no email (WhatsApp)",
  no_contact: "No website, email, or phone",
  no_email: "No email found",
};
