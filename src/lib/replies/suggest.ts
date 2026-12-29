// Suggests the owner's answer to a prospect's reply: a short outline of the fix
// their first email proposed, plus the questions needed for a fixed quote.
// Never invents prices or facts. Client-safe (no server imports).

import type { Finding } from "@/lib/drafts/findings";

export type ReplyKind = "positive" | "negative" | "other";

export const REPLY_KIND_LABELS: Record<ReplyKind, string> = {
  positive: "Interested",
  negative: "Not interested",
  other: "Question or other",
};

const NEGATIVE =
  /\b(no,? thanks?|no thank you|not interested|unsubscribe|remove (me|us)|stop (emailing|contacting)|don['’]?t (email|contact))\b/i;
const POSITIVE =
  /\b(yes|yeah|yep|sure|ok(ay)?|interested|please send|send (it|the outline|me|us)|go ahead|sounds good|tell me more|would like|let['’]?s talk|happy to)\b/i;

/** What the prospect said, judged from the start of their own message. */
export function classifyReply(text: string): ReplyKind {
  const opening = text.trim().slice(0, 400);
  if (NEGATIVE.test(opening)) return "negative";
  if (POSITIVE.test(opening)) return "positive";
  return "other";
}

type Plan = { intro: string; bullets: string[]; questions: string[] };

function planFor(finding: Finding, companyName: string): Plan {
  const key = finding.key;
  const label = finding.idea.replace(/\s+on your website$/i, "");
  const bookingLike =
    key === "no_online_workflow_found" ||
    key === "manual_process_language" ||
    /book|reserv|appointment|order|quote|enquir|request/i.test(label);

  if (bookingLike) {
    return {
      intro: `Here's a short outline for ${label} at ${companyName}:`,
      bullets: [
        "A simple page on your website (and a link you can share on Google, Instagram and WhatsApp) where customers pick what they need and when.",
        "Every request comes straight to you by email or WhatsApp with the customer's name and number, so nothing gets missed on a busy day.",
        "Customers get an instant confirmation, and a reminder before their visit to cut no-shows.",
        "You stay in control of opening hours, limits and blocked dates.",
        "It works well on phones, since that's how most people book.",
      ],
      questions: [
        "Roughly how many bookings or requests do you handle in a typical week?",
        "How do they come in today: calls, WhatsApp, or walk-ins?",
        "Do you already have a website, and who manages it?",
      ],
    };
  }
  switch (key) {
    case "no_website":
      return {
        intro: `Here's a short outline for a website for ${companyName}:`,
        bullets: [
          "A clean, fast site with your services, opening hours, location map and photos.",
          "One-tap call and WhatsApp buttons, plus a simple contact or booking form.",
          "Set up so you show up properly when people search for you on Google.",
          "Works well on phones, and easy for you to update later.",
        ],
        questions: [
          "Which services matter most to show first?",
          "Do you have a logo and a few photos, or should I plan for those?",
          "Do you already own a domain name?",
        ],
      };
    case "no_mobile_viewport":
      return {
        intro: `Here's a short outline for making the ${companyName} website work well on phones:`,
        bullets: [
          "Rework the layout so text, menus and buttons fit any phone screen.",
          "Make calling, WhatsApp and directions one tap away.",
          "Keep your current content and design style, just made phone-friendly.",
          "Test it on common phones before it goes live.",
        ],
        questions: [
          "Who manages the website today, and what is it built with (WordPress, Wix, custom)?",
          "Are there pages you'd like to update while we're at it?",
        ],
      };
    case "slow_website":
      return {
        intro: `Here's a short outline for speeding up the ${companyName} website:`,
        bullets: [
          "Measure what slows it down today (images, plugins, hosting).",
          "Compress and resize images, and remove anything that isn't needed.",
          "Set up caching so returning visitors get pages almost instantly.",
          "Share a before-and-after speed report.",
        ],
        questions: [
          "What is the site built with, and where is it hosted?",
          "Can you share access, or would you prefer I work with your current developer?",
        ],
      };
    case "not_https":
      return {
        intro: `Here's a short outline for securing the ${companyName} website:`,
        bullets: [
          "Install a free security certificate so the site loads over https.",
          'Redirect every old link so nothing breaks and the "Not secure" warning disappears.',
          "Check forms and contact details still work afterwards.",
        ],
        questions: [
          "Where is the website hosted, and who has the login?",
          "Is anything else on the site you'd like fixed at the same time?",
        ],
      };
    case "copyright_outdated":
      return {
        intro: `Here's a short outline for refreshing the ${companyName} website:`,
        bullets: [
          "Update the content, prices and contact details so everything is current.",
          "Freshen the design so it feels modern and trustworthy.",
          "Add easy contact options: call, WhatsApp and a short form.",
          "Make sure it works well on phones.",
        ],
        questions: [
          "Which parts of the site are most out of date?",
          "What is it built with, and who manages it today?",
        ],
      };
    default:
      return {
        intro: `Here's a short outline for ${label} at ${companyName}:`,
        bullets: [
          `Set up ${label} so customers can do it themselves online.`,
          "Every request reaches you straight away by email or WhatsApp.",
          "Simple for your team to manage, and works well on phones.",
        ],
        questions: [
          "How do customers handle this with you today?",
          "Do you already have a website, and who manages it?",
        ],
      };
  }
}

export function suggestReply(input: {
  kind: ReplyKind;
  companyName: string;
  contactName?: string;
  finding: Finding;
  sender: { name: string; role: string; portfolioUrl: string };
}) {
  const greeting = input.contactName?.trim() ? `Hi ${input.contactName.trim()},` : "Hi,";
  const signature = [
    "Best regards,",
    input.sender.name,
    input.sender.role,
    input.sender.portfolioUrl,
  ]
    .filter(Boolean)
    .join("\n");

  if (input.kind === "negative") {
    return [
      greeting,
      `Thanks for letting me know. I won't contact you again. Wishing ${input.companyName} all the best.`,
      signature,
    ].join("\n\n");
  }

  const plan = planFor(input.finding, input.companyName);
  const opening =
    input.kind === "positive"
      ? "Thanks for getting back to me."
      : "Thanks for getting back to me. Happy to answer any questions. In short, here's what I had in mind.";
  return [
    greeting,
    opening,
    [plan.intro, ...plan.bullets.map((item) => `- ${item}`)].join("\n"),
    "Timeline: usually 1 to 2 weeks once we agree the details.",
    [
      "To give you a fixed quote, could you tell me:",
      ...plan.questions.map((item, index) => `${index + 1}. ${item}`),
    ].join("\n"),
    "Looking forward to hearing from you.",
    signature,
  ].join("\n\n");
}

/** Opens the owner's own email app with the answer filled in. */
export function mailtoLink(to: string, subject: string, body: string) {
  const reSubject = /^re:/i.test(subject.trim())
    ? subject.trim()
    : `Re: ${subject.trim()}`;
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(reSubject)}&body=${encodeURIComponent(body)}`;
}

/** Opens a Gmail compose window in the browser with the answer filled in. */
export function gmailComposeLink(to: string, subject: string, body: string) {
  const reSubject = /^re:/i.test(subject.trim())
    ? subject.trim()
    : `Re: ${subject.trim()}`;
  const params = new URLSearchParams({ view: "cm", fs: "1", to, su: reSubject, body });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export const SAMPLE_LINK_PLACEHOLDER = "[paste your sample link]";

const CHASING = /\b(where|waiting|any update|still|yet)\b/i;

/** Short, chat-style answer for a WhatsApp reply. No email signature. */
export function suggestWhatsappReply(input: {
  replyText: string;
  companyName: string;
  finding: Finding;
}) {
  const reply = input.replyText.trim();
  if (!reply) return "";
  const kind = classifyReply(reply);
  if (kind === "negative") {
    return `No problem at all, thanks for letting me know. Wishing ${input.companyName} all the best!`;
  }
  if (CHASING.test(reply.slice(0, 200))) {
    return [
      `So sorry for the delay! Here's ${input.finding.offer} I made for ${input.companyName}:`,
      SAMPLE_LINK_PLACEHOLDER,
      "Let me know what you think. I'm happy to adjust anything.",
    ].join("\n\n");
  }
  if (kind === "positive") {
    return [
      `Great, thank you! I'll put together ${input.finding.offer} for ${input.companyName} and send you the link here within 24 hours.`,
      "Is there anything you'd especially like me to include?",
    ].join("\n\n");
  }
  return [
    "Thanks for your message! Happy to help.",
    `In short, I'd suggest ${input.finding.idea}. I can make ${input.finding.offer} for you to look at first. It's free, with no obligation. Should I go ahead?`,
  ].join("\n\n");
}

/** Message for sending the finished sample. */
export function shareSampleMessage(companyName: string, finding: Finding) {
  return [
    `Hello ${companyName} team, here's ${finding.offer} I made for you:`,
    SAMPLE_LINK_PLACEHOLDER,
    "It's free to look at, with no obligation. Let me know what you think, and I'm happy to adjust anything.",
  ].join("\n\n");
}
