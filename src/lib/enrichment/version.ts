// Bumped whenever website research changes in a way that makes older findings
// unreliable. Leads researched with an older version are researched again
// before an email based on them is sent (see lib/drafts/recheck.ts).
//  1: original detector (could miss booking/ordering run by another service)
//  2: provider-aware detector, quoted highlights, upscale-dining and thin-site rules
//  3: stricter highlights (no labels, buttons, garbled text or shouting)
export const RESEARCH_VERSION = 3;

export function researchIsCurrent(lead: { researchVersion?: number }) {
  return (lead.researchVersion ?? 0) >= RESEARCH_VERSION;
}
