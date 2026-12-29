import {
  analyzeLeadWebsite,
  analyzeLeadWithoutWebsite,
  emailTypeFor,
} from "@/lib/enrichment/analyze";
import { fetchPublicWebsite } from "@/lib/enrichment/safe-website";
import type { LeadDocument } from "@/models/Lead";
import { Niche } from "@/models/Niche";
import { RESEARCH_VERSION } from "@/lib/enrichment/version";

export async function enrichLeadDocument(lead: LeadDocument) {
  const niche =
    (lead.niche ? await Niche.findOne({ name: lead.niche, active: true }) : null) ??
    (await Niche.findOne({ active: true }).sort({ isPreset: -1, name: 1 }));
  if (!niche) throw new Error("Add an active niche before enriching this lead.");

  const enrichment = lead.website
    ? await (async () => {
        const website = await fetchPublicWebsite(lead.website!);
        if (!website.pages.length) {
          throw new Error(
            "No public pages were available to inspect. The site may block automated access.",
          );
        }
        return analyzeLeadWebsite(lead, niche, website);
      })()
    : analyzeLeadWithoutWebsite(lead, niche);

  lead.set({
    websiteSnapshot: enrichment.websiteSnapshot,
    detectedTools: enrichment.detectedTools,
    siteHighlights: enrichment.siteHighlights,
    needSignals: enrichment.needSignals,
    score: enrichment.score,
    enrichedAt: new Date(),
    researchVersion: RESEARCH_VERSION,
  });
  if (!lead.email && enrichment.email) {
    lead.email = enrichment.email;
    lead.emailType = enrichment.emailType;
    lead.emailSourceUrl = enrichment.emailSourceUrl;
    lead.emailFoundAt = new Date();
    lead.emailStatus = "unverified";
  }
  if (lead.email && !lead.emailType) lead.emailType = emailTypeFor(lead.email);
  if (!lead.contactName && enrichment.contactName) {
    lead.contactName = enrichment.contactName;
    lead.contactRole = enrichment.contactRole;
  }
  await lead.save();
  return lead;
}
