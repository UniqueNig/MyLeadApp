import type { LeadEmailStatus, LeadEmailType, LeadStatus } from "@/lib/leads/constants";
import type { LeadDocument } from "@/models/Lead";

export type LeadDTO = {
  _id: string;
  companyName: string;
  website?: string;
  domain?: string;
  placeId?: string;
  niche?: string;
  address?: string;
  city?: string;
  country?: string;
  phone?: string;
  rating?: number;
  reviewCount?: number;
  contactName?: string;
  contactRole?: string;
  email?: string;
  emailType?: LeadEmailType;
  emailSourceUrl?: string;
  emailFoundAt?: string;
  emailStatus: LeadEmailStatus;
  needSignals: { key: string; value: boolean; evidence?: string }[];
  websiteSnapshot?: string;
  detectedTools: string[];
  source?: string;
  enrichedAt?: string;
  score: number;
  status: LeadStatus;
  regionFlags: string[];
  nextActionAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

export function serializeLead(lead: LeadDocument): LeadDTO {
  return {
    _id: lead._id.toString(),
    companyName: lead.companyName,
    website: lead.website,
    domain: lead.domain,
    placeId: lead.placeId,
    niche: lead.niche,
    address: lead.address,
    city: lead.city,
    country: lead.country,
    phone: lead.phone,
    rating: lead.rating,
    reviewCount: lead.reviewCount,
    contactName: lead.contactName,
    contactRole: lead.contactRole,
    email: lead.email,
    emailType: lead.emailType,
    emailSourceUrl: lead.emailSourceUrl,
    emailFoundAt: lead.emailFoundAt?.toISOString(),
    emailStatus: lead.emailStatus,
    needSignals: lead.needSignals.map((signal) => ({
      key: signal.key,
      value: signal.value,
      evidence: signal.evidence,
    })),
    websiteSnapshot: lead.websiteSnapshot,
    detectedTools: [...lead.detectedTools],
    source: lead.source,
    enrichedAt: lead.enrichedAt?.toISOString(),
    score: lead.score,
    status: lead.status,
    regionFlags: [...lead.regionFlags],
    nextActionAt: lead.nextActionAt?.toISOString(),
    notes: lead.notes,
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}
