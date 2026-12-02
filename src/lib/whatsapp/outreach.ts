// WhatsApp-first outreach for leads that publish a phone number but no email.
// Fieldnote only prepares the text and a wa.me link; the owner sends every
// message from their own WhatsApp. Client-safe (no server imports).

import { leadFinding, senderIntro } from "@/lib/drafts/findings";

export const WHATSAPP_STAGES = [
  "opened",
  "messaged",
  "followed_up",
  "replied",
  "agreed",
  "declined",
  "no_response",
  "not_on_whatsapp",
] as const;

export type WhatsappStage = (typeof WHATSAPP_STAGES)[number];

export const WHATSAPP_STAGE_LABELS: Record<WhatsappStage, string> = {
  opened: "Opened in WhatsApp",
  messaged: "Messaged",
  followed_up: "Followed up once",
  replied: "Replied",
  agreed: "Agreed to an email",
  declined: "Not interested",
  no_response: "No response (closed)",
  not_on_whatsapp: "Not on WhatsApp",
};

/** Stages that still need the owner’s attention in the queue. */
export const ACTIVE_WHATSAPP_STAGES: WhatsappStage[] = [
  "messaged",
  "followed_up",
  "replied",
  "agreed",
];

/** Days to wait before the single follow-up nudge. */
export const FOLLOW_UP_AFTER_DAYS = 4;

/** A gentle daily ceiling to stay personal and avoid WhatsApp spam flags. */
export const SUGGESTED_DAILY_MESSAGES = 15;

export type WhatsappOutreachRecord = {
  stage: WhatsappStage;
  openedAt?: Date | string;
  messagedAt?: Date | string;
  followUpDueAt?: Date | string;
  followedUpAt?: Date | string;
  respondedAt?: Date | string;
};

type MessageLead = {
  companyName: string;
  city?: string;
  niche?: string;
  website?: string;
  needSignals: { key: string; value: boolean; evidence?: string }[];
};

type MessageSender = { senderName: string; senderRole: string };

const PARAGRAPH_BREAK = "\n\n";

/**
 * The first, permission-asking message: what we noticed, why it matters to
 * them, and the specific fix, in short paragraphs.
 */
export function whatsappOpener(
  lead: MessageLead,
  sender: MessageSender,
  pitchAngle?: string,
) {
  const finding = leadFinding(lead, pitchAngle);
  return [
    `Hello ${lead.companyName} team,`,
    `${senderIntro(sender.senderName, sender.senderRole)} ${finding.observation} ${finding.impact}`.trim(),
    `Would it help if I sent you a short idea for ${finding.idea}? Happy to share it here or by email.`,
    "If not, no problem at all. Just let me know and I won’t message again.",
  ].join(PARAGRAPH_BREAK);
}

/** The single follow-up, sent only if there was no reply. */
export function whatsappFollowUp(
  lead: MessageLead,
  sender: MessageSender,
  pitchAngle?: string,
) {
  const finding = leadFinding(lead, pitchAngle);
  return [
    `Hello again ${lead.companyName} team,`,
    `It’s ${sender.senderName.trim().split(/\s+/)[0]}. Just checking whether you’d like that short idea for ${finding.idea}.`,
    "If it’s not a priority right now, that’s completely fine and I won’t message again.",
  ].join(PARAGRAPH_BREAK);
}

export function whatsappLink(digits: string, text: string) {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Fallback for numbers that are not on WhatsApp; opens the phone’s SMS app. */
export function smsLink(digits: string, text: string) {
  return `sms:+${digits}?body=${encodeURIComponent(text)}`;
}

export function permissionEvidenceFromWhatsapp(
  outreach: Pick<WhatsappOutreachRecord, "respondedAt"> | undefined,
) {
  const when = outreach?.respondedAt
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(outreach.respondedAt))
    : "";
  return `Agreed on WhatsApp${when ? ` on ${when}` : ""} to receive an email with my idea.`;
}
