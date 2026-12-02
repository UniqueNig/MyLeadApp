// WhatsApp-first outreach for leads that publish a phone number but no email.
// Fieldnote only prepares the text and a wa.me link; the owner sends every
// message from their own WhatsApp. Client-safe (no server imports).

import { observationSentence, strongestSignal } from "@/lib/drafts/observation";

export const WHATSAPP_STAGES = [
  "messaged",
  "followed_up",
  "replied",
  "agreed",
  "declined",
  "no_response",
] as const;

export type WhatsappStage = (typeof WHATSAPP_STAGES)[number];

export const WHATSAPP_STAGE_LABELS: Record<WhatsappStage, string> = {
  messaged: "Messaged",
  followed_up: "Followed up once",
  replied: "Replied",
  agreed: "Agreed to an email",
  declined: "Not interested",
  no_response: "No response (closed)",
};

/** Days to wait before the single follow-up nudge. */
export const FOLLOW_UP_AFTER_DAYS = 4;

/** A gentle daily ceiling to stay personal and avoid WhatsApp spam flags. */
export const SUGGESTED_DAILY_MESSAGES = 15;

export type WhatsappOutreachRecord = {
  stage: WhatsappStage;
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

function article(word: string) {
  return /^[aeiou]/i.test(word.trim()) ? "an" : "a";
}

function introduction(sender: MessageSender) {
  const role = sender.senderRole.trim();
  return role
    ? `I’m ${sender.senderName}, ${article(role)} ${role.toLocaleLowerCase("en")}.`
    : `I’m ${sender.senderName}.`;
}

function ideaPhrase(pitchAngle?: string) {
  const angle = pitchAngle?.trim().replace(/[.!?]+$/, "");
  if (!angle) return "a short idea for your business online";
  const lower = angle.charAt(0).toLocaleLowerCase("en") + angle.slice(1);
  return `a short idea for ${lower}`;
}

/** The first, permission-asking message. */
export function whatsappOpener(
  lead: MessageLead,
  sender: MessageSender,
  pitchAngle?: string,
) {
  const signal = strongestSignal(lead.needSignals);
  const observation = signal
    ? observationSentence(signal)
    : `I came across ${lead.companyName}${lead.city ? ` in ${lead.city}` : ""}.`;
  return [
    `Hello, ${introduction(sender)}`,
    observation,
    `Would it be okay if I sent you ${ideaPhrase(pitchAngle)}? Happy to share it here or by email.`,
    "If it’s not useful, no problem at all. Just let me know and I won’t message again.",
  ].join(" ");
}

/** The single follow-up, sent only if there was no reply. */
export function whatsappFollowUp(sender: MessageSender, pitchAngle?: string) {
  return [
    `Hello again, it’s ${sender.senderName}.`,
    `Just checking whether you’d like ${ideaPhrase(pitchAngle)}.`,
    "If it’s not a priority right now, that’s completely fine and I won’t message again.",
  ].join(" ");
}

export function whatsappLink(digits: string, text: string) {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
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
