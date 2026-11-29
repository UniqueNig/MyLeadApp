import { findLeadSuppression } from "@/lib/compliance/suppression";
import { verifyEmailAddress } from "@/lib/email/verify";
import { scoreLead } from "@/lib/enrichment/analyze";
import type { LeadDocument } from "@/models/Lead";
import { Niche } from "@/models/Niche";

async function refreshLeadScore(lead: LeadDocument) {
  const niche = lead.niche
    ? await Niche.findOne({ name: lead.niche, active: true })
    : null;
  if (niche) lead.score = scoreLead(lead, niche, lead.needSignals);
}

export async function verifyLeadDocument(lead: LeadDocument) {
  if (!lead.email) throw new Error("Add a business email before checking it.");

  const suppression = await findLeadSuppression({
    email: lead.email,
    domain: lead.domain,
  });
  if (suppression) {
    lead.emailStatus = "invalid";
    await refreshLeadScore(lead);
    await lead.save();
    return {
      emailStatus: lead.emailStatus,
      message: "This address or its business domain is on the suppression list.",
      suppressed: true,
    };
  }

  const result = await verifyEmailAddress(lead.email);
  lead.emailStatus = result.status;
  await refreshLeadScore(lead);
  await lead.save();
  return {
    emailStatus: result.status,
    message: result.message,
    suppressed: false,
  };
}
