// Turns a lead's research into the specific problem it faces, why that matters
// to the business, and the concrete fix, in plain words. Email drafts and
// WhatsApp openers both use this, so every message is about that business's
// real situation rather than a generic pitch. Client-safe (no server imports).

import { capWords, strongestSignal, signalPriority } from "@/lib/drafts/observation";

export type Finding = {
  key: string;
  /** What we saw, written to the business. No ": " (the approval check splits on it). */
  observation: string;
  /** Why it matters to them, in one short sentence. */
  impact: string;
  /** The fix, as a noun phrase: "I'd suggest …" / "a short idea for …". */
  idea: string;
  /** Something small the owner can make and show first: "I can make …". */
  offer: string;
  /** A specific, calm subject line under 8 words. */
  subject: string;
};

type Signal = { key: string; value: boolean; evidence?: string };

type FindingLead = {
  companyName: string;
  city?: string;
  needSignals: Signal[];
};

function capitalise(text: string) {
  return text.charAt(0).toLocaleUpperCase("en") + text.slice(1);
}

function lowerFirst(text: string) {
  return text.charAt(0).toLocaleLowerCase("en") + text.slice(1);
}

/** "the Novacare website" for short names, "your website" for long ones. */
function siteOf(companyName: string) {
  const name = companyName.trim();
  return name && name.split(/\s+/).length <= 4 ? `the ${name} website` : "your website";
}

export function describeFinding(signal: Signal, companyName: string): Finding {
  const evidence = signal.evidence?.trim() ?? "";
  const site = siteOf(companyName);
  const Site = capitalise(site);

  if (signal.key.startsWith("missing_")) {
    const rawLabel = evidence.match(/^No visible signs of (.+?) were found/i)?.[1];
    if (rawLabel) {
      // A long list reads badly; name only its first item.
      const label = capWords(
        rawLabel.split(/\s+/).length > 6
          ? rawLabel.split(/,|\s+or\s+/)[0].trim()
          : rawLabel,
        6,
      );
      return {
        key: signal.key,
        observation: `I couldn’t find any ${label} on ${site}.`,
        impact: "Customers may have to call or visit instead, and some may give up.",
        idea: `${label} on your website`,
        offer: `a sample page showing ${label}`,
        subject: capitalise(capWords(label, 6)),
      };
    }
  }

  switch (signal.key) {
    case "no_website":
      return {
        key: signal.key,
        observation: `I couldn’t find a website for ${companyName.trim() || "your business"}.`,
        impact:
          "Many people now look a business up online before they visit, so they may choose one they can find.",
        idea: "a simple website where people can see your services and reach you",
        offer: "a sample homepage",
        subject: "Helping people find you online",
      };
    case "no_online_workflow_found":
      return {
        key: signal.key,
        observation: `I couldn’t see a way to book, order, or ask for a quote on ${site}.`,
        impact: "That can mean more calls for your staff, and some people may give up.",
        idea: "an online booking and request form that sends each one straight to you",
        offer: "a sample booking and request page",
        subject: "Taking bookings online",
      };
    case "no_mobile_viewport":
      return {
        key: signal.key,
        observation: `${Site} doesn’t fit well on phone screens.`,
        impact:
          "Most visitors browse on their phones, so reading it or contacting you can be hard.",
        idea: "a version of your site that works properly on phones",
        offer: "a sample homepage that fits phones",
        subject: "Your website on phones",
      };
    case "manual_process_language": {
      const phrase = evidence.match(/[“"](.+?)[”"]/)?.[1];
      return {
        key: signal.key,
        observation:
          phrase && !phrase.includes(":")
            ? `${Site} says “${capWords(phrase, 10)}”.`
            : `${Site} asks customers to call or message to get things done.`,
        impact: "That means each request depends on someone being free to answer.",
        idea: "a simple online form that collects these requests for you",
        offer: "a sample request form",
        subject: "Fewer calls, more bookings",
      };
    }
    case "copyright_outdated": {
      const year = evidence.match(/(20\d{2})/)?.[1];
      return {
        key: signal.key,
        observation: year
          ? `${Site} still shows ${year} in its footer.`
          : `Parts of ${site} look like they haven’t been updated in a while.`,
        impact: "Visitors can take that as a sign the details may be out of date.",
        idea: "a refreshed site with current details and easy contact options",
        offer: "a sample of a fresh homepage",
        subject: "A quick website refresh",
      };
    }
    case "not_https":
      return {
        key: signal.key,
        observation: `${Site} isn’t on a secure (https) connection.`,
        impact: "Browsers show a “Not secure” warning there, which can put visitors off.",
        idea: "moving the site to a secure connection",
        offer: "a short guide on how to fix it",
        subject: "Your website’s security warning",
      };
    case "slow_website":
      return {
        key: signal.key,
        observation: `${Site} took several seconds to load when I visited.`,
        impact: "Many visitors leave before a slow page finishes opening.",
        idea: "making the site load faster",
        offer: "a faster sample homepage",
        subject: "Speeding up your website",
      };
    default:
      return {
        key: signal.key,
        observation: capWords(evidence.replace(/:\s*/g, " - "), 18),
        impact: "",
        idea: "a simpler way for customers to reach you online",
        offer: "a sample homepage",
        subject: "An idea for your website",
      };
  }
}

/**
 * The finding to lead with. `variant` picks the next-strongest finding when a
 * draft is regenerated, so a second draft isn't a copy of the first.
 */
export function leadFinding(
  lead: FindingLead,
  fallbackIdea?: string,
  variant = 0,
): Finding {
  const usable = lead.needSignals
    .filter((item) => item.value && item.evidence?.trim())
    .sort((a, b) => signalPriority(a.key) - signalPriority(b.key));
  const signal = usable.length
    ? usable[Math.abs(variant) % usable.length]
    : strongestSignal(lead.needSignals);
  if (signal) return describeFinding(signal, lead.companyName);

  const idea = fallbackIdea?.trim()
    ? lowerFirst(fallbackIdea.trim().replace(/[.!?]+$/, ""))
    : "a simple way for customers to find and reach you online";
  return {
    key: "none",
    observation: `I came across ${lead.companyName}${lead.city ? ` in ${lead.city}` : ""}.`,
    impact: "",
    idea,
    offer: "a sample homepage",
    subject: capitalise(capWords(idea, 6)),
  };
}

/** "I’m Emmanuel, a freelance fullstack developer." */
export function senderIntro(name: string, role: string, firstNameOnly = false) {
  const shown = firstNameOnly ? name.trim().split(/\s+/)[0] : name.trim();
  const cleanRole = role.trim();
  if (!cleanRole) return `I’m ${shown}.`;
  const article = /^[aeiou]/i.test(cleanRole) ? "an" : "a";
  return `I’m ${shown}, ${article} ${cleanRole.toLocaleLowerCase("en")}.`;
}
