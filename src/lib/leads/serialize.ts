import type { LeadEmailStatus, LeadEmailType, LeadStatus } from "@/lib/leads/constants";
import type { PermissionBasis } from "@/lib/compliance/permission";
import type { WhatsappStage } from "@/lib/whatsapp/outreach";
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
  contactPermission?: {
    email: string;
    basis: PermissionBasis;
    evidence: string;
    recordedAt: string;
  };
  whatsappOutreach?: {
    stage: WhatsappStage;
    openedAt?: string;
    messagedAt?: string;
    followUpDueAt?: string;
    followedUpAt?: string;
    respondedAt?: string;
    messageText?: string;
    followUpText?: string;
    replyText?: string;
  };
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
    contactPermission: lead.contactPermission
      ? {
          email: lead.contactPermission.email,
          basis: lead.contactPermission.basis,
          evidence: lead.contactPermission.evidence,
          recordedAt: lead.contactPermission.recordedAt.toISOString(),
        }
      : undefined,
    whatsappOutreach: lead.whatsappOutreach
      ? {
          stage: lead.whatsappOutreach.stage,
          openedAt: lead.whatsappOutreach.openedAt?.toISOString(),
          messagedAt: lead.whatsappOutreach.messagedAt?.toISOString(),
          followUpDueAt: lead.whatsappOutreach.followUpDueAt?.toISOString(),
          followedUpAt: lead.whatsappOutreach.followedUpAt?.toISOString(),
          respondedAt: lead.whatsappOutreach.respondedAt?.toISOString(),
          messageText: lead.whatsappOutreach.messageText,
          followUpText: lead.whatsappOutreach.followUpText,
          replyText: lead.whatsappOutreach.replyText,
        }
      : undefined,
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
