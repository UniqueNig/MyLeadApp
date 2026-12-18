// WhatsApp outreach for leads that list a phone number and can’t be emailed yet
// (no published email, or one that needs permission first).
// Fieldnote only prepares the text and a wa.me link; the owner sends every
// message from their own WhatsApp. Client-safe (no server imports).

import { leadFinding, senderIntro } from "@/lib/drafts/findings";
import { builtSentence, pickProject, type ProofProject } from "@/lib/drafts/proof";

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
  messageText?: string;
  followUpText?: string;
  replyText?: string;
};

type MessageLead = {
  companyName: string;
  city?: string;
  niche?: string;
  website?: string;
  needSignals: { key: string; value: boolean; evidence?: string }[];
};

type MessageSender = {
  senderName: string;
  senderRole: string;
  portfolioUrl?: string;
  sampleProjects?: ProofProject[];
};

const PARAGRAPH_BREAK = "\n\n";

/** One line of proof: the closest past project with its link, or the portfolio. */
function proofLine(lead: MessageLead, sender: MessageSender) {
  const project = pickProject(sender.sampleProjects, lead);
  const portfolio = sender.portfolioUrl?.trim();
  if (project?.url)
    return `${builtSentence(project)} You can see it here: ${project.url}`;
  if (!portfolio) return project ? builtSentence(project) : "";
  return project
    ? `${builtSentence(project)} You can see my work here: ${portfolio}`
    : `You can see websites I have built here: ${portfolio}`;
}

/**
 * The first message: what we noticed, why it matters to them, something small
 * they can look at before paying anything, and proof of past work.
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
    `I can make ${finding.offer} for you to look at first. It’s free, and you don’t have to take it further. Should I make it? Just reply “yes”.`,
    proofLine(lead, sender),
    "If you’re not interested, tell me and I won’t message again.",
  ]
    .filter(Boolean)
    .join(PARAGRAPH_BREAK);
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
    `It’s ${sender.senderName.trim().split(/\s+/)[0]}. I can still make ${finding.offer} for you to look at, free. Should I go ahead?`,
    "If it’s not for you, no problem. I won’t message again.",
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
