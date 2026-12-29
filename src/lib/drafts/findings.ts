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
  niche?: string;
  needSignals: Signal[];
};

function capitalise(text: string) {
  return text.charAt(0).toLocaleUpperCase("en") + text.slice(1);
}

function lowerFirst(text: string) {
  return text.charAt(0).toLocaleLowerCase("en") + text.slice(1);
}

/** "the Novacare website" for short names, "your website" for long ones. */
/** "Bamboo Terrace (Golf Course Hotel)" → "Bamboo Terrace"; "EPIC Inc." → "EPIC". */
export function spokenName(companyName: string) {
  const name = companyName
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/[\s,]+(inc|ltd|llc|plc|limited|corp|co|gmbh|pty|s\.?a|lda)\.?$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return name || companyName.trim();
}

function siteOf(companyName: string) {
  const name = spokenName(companyName);
  const bare = name.replace(/^the\s+/i, "");
  return bare && bare.split(/\s+/).length <= 4 ? `the ${bare} website` : "your website";
}

/** A stable number for a business, so its wording is varied but repeatable. */
export function seedFor(text: string) {
  let hash = 2166136261;
  for (const char of text.toLocaleLowerCase("en")) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** One item from a list, chosen by the seed and a salt for each slot. */
export function pick<T>(items: readonly T[], seed: number, salt = 0): T {
  return items[((seed + Math.imul(salt + 1, 2654435761)) >>> 0) % items.length] ?? items[0];
}

type Kind =
  | "restaurant"
  | "salon"
  | "clinic"
  | "fitness"
  | "hotel"
  | "trades"
  | "professional"
  | "school"
  | "realestate"
  | "nonprofit"
  | "general";

function kindOf(niche?: string): Kind {
  const text = (niche ?? "").toLocaleLowerCase("en");
  if (/nonprofit|non-profit|charit|ngo\b|foundation|communit/.test(text)) return "nonprofit";
  if (/restaurant|cafe|café|food|bar|bakery|catering/.test(text)) return "restaurant";
  if (/salon|spa|beauty|barber|nail|hair|lash|brow/.test(text)) return "salon";
  if (/clinic|dental|dentist|health|medical|physio|vet|pharmacy|optician/.test(text)) return "clinic";
  if (/fitness|gym|yoga|pilates|studio|martial|dance/.test(text)) return "fitness";
  if (/travel|hotel|hospitality|guest|lodge|tour/.test(text)) return "hotel";
  if (/construction|trade|plumb|electric|roof|clean|repair|garden|landscap/.test(text)) return "trades";
  if (/law|legal|account|tax|consult|agency/.test(text)) return "professional";
  if (/school|tutor|education|academy|training/.test(text)) return "school";
  if (/real estate|property|realtor|letting/.test(text)) return "realestate";
  return "general";
}

type Topic =
  | "booking"
  | "reservations"
  | "ordering"
  | "quote"
  | "donation"
  | "volunteer"
  | "forms"
  | "other";

function topicOf(text: string): Topic {
  const lower = text.toLocaleLowerCase("en");
  if (/donat|giving|\bgive\b|fundrais/.test(lower)) return "donation";
  if (/volunteer/.test(lower)) return "volunteer";
  if (/quote|estimate|reorder/.test(lower)) return "quote";
  if (/portal|intake|\bforms?\b|registration|sign-?up|check-?in/.test(lower)) return "forms";
  if (/order|deliver|takeaway|pick\s?up|shop|store/.test(lower)) return "ordering";
  if (/reserv|table/.test(lower)) return "reservations";
  if (/book|appoint|schedul|class|session|consult|enrol/.test(lower)) return "booking";
  if (/quote|estimate|enquir|request/.test(lower)) return "quote";
  return "other";
}

/** Why a missing way to book or order matters, for this kind of business. */
const ACTION_IMPACT: Record<Kind, Partial<Record<Topic, string[]>>> = {
  restaurant: {
    reservations: [
      "People choosing where to eat tonight often pick the place they can book in a few taps.",
      "A lot of table decisions happen late in the evening, when nobody is free to answer the phone.",
    ],
    booking: [
      "People choosing where to eat tonight often pick the place they can book in a few taps.",
    ],
    ordering: [
      "People who want takeaway tonight usually order from the place that lets them do it in a few taps.",
      "When ordering means a phone call, busy evenings can mean missed orders.",
    ],
  },
  salon: {
    booking: [
      "Many clients decide to book in the evening, when the salon is closed, and go with whoever lets them book there and then.",
      "New clients often book on impulse from their phone, and a call can be one step too many.",
    ],
  },
  clinic: {
    forms: [
      "Patients often like to fill in their forms at home, so the first visit starts on time.",
      "When forms are done online before the visit, the front desk isn’t retyping them.",
    ],
    booking: [
      "Patients who can’t book outside opening hours often wait, or call another practice.",
      "Booking by phone means patients have to catch you while the front desk is free.",
    ],
  },
  fitness: {
    booking: [
      "People who can’t grab a class spot from their phone often don’t come back to try again.",
      "A new member’s first booking is easiest when it takes a minute on their phone.",
    ],
  },
  hotel: {
    reservations: [
      "Guests who can’t check dates and book direct often book through a site that takes a commission.",
    ],
    booking: [
      "Guests who can’t check dates and book direct often book through a site that takes a commission.",
    ],
  },
  trades: {
    quote: [
      "People with a job to get done usually go with whoever lets them send the details first.",
      "Most people asking for a quote contact two or three businesses and go with the first clear answer.",
    ],
    booking: [
      "People with a job to get done usually go with whoever lets them book first.",
    ],
  },
  professional: {
    booking: [
      "New clients often get in touch after hours, when nobody is there to answer.",
    ],
    quote: [
      "New clients often get in touch after hours, when nobody is there to answer.",
    ],
  },
  school: {
    booking: [
      "Parents usually look into this in the evening, after work, when the office is closed.",
    ],
  },
  realestate: {
    booking: [
      "Buyers and renters often want to book a viewing straight away, while they’re still looking.",
    ],
  },
  nonprofit: {
    donation: [
      "People who decide to give often do it there and then on their phone, and the moment can pass.",
      "Someone reading about your work is most ready to give right then, before they close the page.",
    ],
    booking: [
      "People who want to take part often look in the evening, when nobody is there to answer.",
    ],
  },
  general: {
    quote: [
      "People asking for a quote often contact two or three firms and go with the first clear answer.",
      "A buyer who can request a quote or reorder at any hour doesn’t have to wait for office hours.",
    ],
    volunteer: [
      "People usually decide to volunteer in a spare moment, and a short online form catches them while they’re keen.",
    ],
    donation: [
      "People who decide to give often do it there and then on their phone, and the moment can pass.",
    ],
    forms: [
      "People often prefer to fill in details at home, in their own time, rather than on the phone.",
    ],
  },
};

const GENERAL_ACTION_IMPACT = [
  "People may have to call or visit instead, and some may give up.",
  "That leaves people calling during opening hours, and some won’t.",
];

function actionImpact(kind: Kind, topic: Topic, seed: number) {
  const options =
    ACTION_IMPACT[kind][topic] ??
    ACTION_IMPACT.general[topic] ??
    (topic === "other" ? undefined : ACTION_IMPACT[kind].booking) ??
    GENERAL_ACTION_IMPACT;
  return pick(options, seed, 1);
}

export function describeFinding(
  signal: Signal,
  companyName: string,
  niche?: string,
): Finding {
  const evidence = signal.evidence?.trim() ?? "";
  const site = siteOf(companyName);
  const Site = capitalise(site);
  const seed = seedFor(companyName);
  const kind = kindOf(niche);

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
      const topic = topicOf(label);
      return {
        key: signal.key,
        // Asking leaves room to be wrong without sounding careless.
        observation: pick(
          [
            `I couldn’t find any ${label} on ${site}. Have I missed it?`,
            `I looked for any sign of ${label} on ${site} and couldn’t see one. Did I miss it?`,
            `I couldn’t spot any ${label} on ${site}, unless I missed it.`,
          ],
          seed,
          2,
        ),
        impact: actionImpact(kind, topic, seed),
        idea: `${label} on your website`,
        offer: pick(
          [`a sample page showing ${label}`, `a quick mock-up of ${label} for your site`],
          seed,
          3,
        ),
        subject: capitalise(capWords(label, 6)),
      };
    }
  }

  switch (signal.key) {
    case "no_website":
      return {
        key: signal.key,
        observation: pick(
          [
            `I couldn’t find a website for ${spokenName(companyName) || "your business"}.`,
            `I searched for ${spokenName(companyName) || "your business"} online and couldn’t find a website.`,
          ],
          seed,
          2,
        ),
        impact: pick(
          [
            "Many people now look a business up online before they visit, so they may choose one they can find.",
            "When people search for a business like yours, the ones with a website are the ones they find first.",
          ],
          seed,
          1,
        ),
        idea: "a simple website where people can see your services and reach you",
        offer: pick(["a sample homepage", "a one-page sample website"], seed, 3),
        subject: pick(["Helping people find you online", "A website for your business"], seed, 4),
      };
    case "no_online_workflow_found": {
      const topic: Topic =
        kind === "restaurant" ? "reservations" : kind === "trades" ? "quote" : "booking";
      const action =
        kind === "restaurant"
          ? "book a table or order"
          : kind === "trades" || kind === "professional"
            ? "ask for a quote or book a visit"
            : "book";
      return {
        key: signal.key,
        observation: pick(
          [
            `I couldn’t see a way to ${action} online on ${site}. Have I missed it?`,
            `I looked for a way to ${action} online on ${site} and couldn’t find one. Did I miss it?`,
          ],
          seed,
          2,
        ),
        impact: actionImpact(kind, topic, seed),
        idea: "an online booking and request form that sends each one straight to you",
        offer: pick(
          ["a sample booking and request page", "a quick mock-up of an online booking page"],
          seed,
          3,
        ),
        subject: kind === "restaurant" ? "Taking table bookings online" : "Taking bookings online",
      };
    }
    case "no_mobile_viewport":
      return {
        key: signal.key,
        observation: pick(
          [
            `${Site} doesn’t fit well on phone screens.`,
            `On my phone, ${site} didn’t fit the screen properly.`,
          ],
          seed,
          2,
        ),
        impact: pick(
          [
            "Most visitors browse on their phones, so reading it or contacting you can be hard.",
            "Most people will see it on a phone first, and a page they have to zoom into is easy to leave.",
          ],
          seed,
          1,
        ),
        idea: "a version of your site that works properly on phones",
        offer: pick(["a sample homepage that fits phones", "a phone-friendly version of your homepage"], seed, 3),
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
        impact: pick(
          [
            "Visitors can take that as a sign the details may be out of date.",
            "Some visitors read an old date as a sign the business may have closed.",
          ],
          seed,
          1,
        ),
        idea: "a refreshed site with current details and easy contact options",
        offer: pick(["a sample of a fresh homepage", "a refreshed version of your homepage"], seed, 3),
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
        observation: pick(
          [
            `${Site} took several seconds to load when I visited.`,
            `When I opened ${site}, it took several seconds to load.`,
          ],
          seed,
          2,
        ),
        impact: "Many visitors leave before a slow page finishes opening.",
        idea: "making the site load faster",
        offer: pick(["a faster sample homepage", "a quick sample of a faster homepage"], seed, 3),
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
  if (signal) return describeFinding(signal, lead.companyName, lead.niche);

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

const PLACE_NOUNS: Record<Kind, string> = {
  restaurant: "places to eat",
  salon: "salons",
  clinic: "clinics",
  fitness: "gyms and studios",
  hotel: "places to stay",
  trades: "local trades",
  professional: "local firms",
  school: "schools",
  realestate: "estate agents",
  nonprofit: "local charities",
  general: "local businesses",
};

/** The street part of a listed address, if it reads like one ("Lumumba Avenue"). */
function streetOf(address: string | undefined, city: string | undefined) {
  if (!address) return "";
  const cityLower = city?.trim().toLocaleLowerCase("en");
  const part = address
    .split(",")
    .map((piece) => piece.trim())
    .find(
      (piece) =>
        /\p{L}{3}/u.test(piece) &&
        piece.toLocaleLowerCase("en") !== cityLower &&
        piece.split(/\s+/).length <= 6 &&
        !/^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/i.test(piece),
    );
  return part ?? "";
}

/**
 * Where they were found, for an email that has none of their own words to
 * quote: "I found you on Lumumba Avenue while looking at places to eat in
 * Kampala." Only listed facts are used; empty when the city is unknown.
 */
export function foundSentence(input: {
  companyName: string;
  niche?: string;
  city?: string;
  address?: string;
}) {
  const city = input.city?.trim();
  if (!city) return "";
  const street = streetOf(input.address, city);
  const where = street ? ` ${/^\d/.test(street) ? "at" : "on"} ${street}` : "";
  const noun = PLACE_NOUNS[kindOf(input.niche)];
  return pick(
    [
      `I was looking at ${noun} in ${city} and found you${where}.`,
      `I found you${where} while looking at ${noun} in ${city}.`,
    ],
    seedFor(input.companyName),
    12,
  );
}
