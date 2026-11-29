import type { LeadInput } from "@/lib/leads/validation";

export function domainFromWebsite(website?: string) {
  if (!website) return undefined;

  try {
    const hostname = new URL(website).hostname.toLowerCase().replace(/\.$/, "");
    return hostname.startsWith("www.") ? hostname.slice(4) : hostname;
  } catch {
    return undefined;
  }
}

export function normalizeLeadInput(input: LeadInput) {
  return {
    ...input,
    website: input.website || undefined,
    domain: domainFromWebsite(input.website),
    email: input.email?.trim().toLowerCase() || undefined,
    emailSourceUrl: input.emailSourceUrl?.trim() || undefined,
    nextActionAt: input.nextActionAt
      ? new Date(`${input.nextActionAt}T12:00:00.000Z`)
      : undefined,
  };
}

export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
