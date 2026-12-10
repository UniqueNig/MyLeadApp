// Turns stored research findings into plain sentences written to the business.
// Shared by email drafts and WhatsApp openers. Client-safe (no server imports).

function countWords(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Shorten a quoted or inserted fragment, never the surrounding sentence. */
export function capWords(text: string, maxWords: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return text.trim();
  return `${words
    .slice(0, maxWords)
    .join(" ")
    .replace(/[.,;:!?]+$/, "")}…`;
}

// Strongest, most specific findings first; a slow load is the weakest evidence.
const SIGNAL_PRIORITY = [
  "missing_",
  "no_online_workflow_found",
  "no_website",
  "no_mobile_viewport",
  "manual_process_language",
  "copyright_outdated",
  "not_https",
  "slow_website",
];

export function signalPriority(key: string) {
  const index = SIGNAL_PRIORITY.findIndex((prefix) => key.startsWith(prefix));
  return index === -1 ? SIGNAL_PRIORITY.length : index;
}

/**
 * Turn a stored research finding into a plain sentence written to the business.
 * Every sentence stays within what the evidence supports and avoids colons,
 * because the approval check splits the personalization note on ": ".
 */
export function observationSentence(signal: { key: string; evidence?: string }) {
  const evidence = signal.evidence?.trim() ?? "";
  if (signal.key.startsWith("missing_")) {
    const label = evidence.match(/^No visible signs of (.+?) were found/i)?.[1];
    if (label) {
      // A long list reads badly when cut; name only its first item instead.
      const short = countWords(label) > 8 ? label.split(/,|\s+or\s+/)[0].trim() : label;
      return `I couldn’t find any ${capWords(short, 8)} on your website.`;
    }
  }
  switch (signal.key) {
    case "no_online_workflow_found":
      return "I couldn’t see a way to book, order, or request a quote online on your website.";
    case "no_website":
      return "I couldn’t find a website listed for your business.";
    case "no_mobile_viewport":
      return "Your website doesn’t seem to be set up to adjust to mobile screens.";
    case "manual_process_language": {
      const phrase = evidence.match(/[“"](.+?)[”"]/)?.[1];
      if (phrase && !phrase.includes(":")) {
        return `Your website says “${capWords(phrase, 6)}”, so some steps may still be done by hand.`;
      }
      return "Your website suggests some customer steps are still handled by hand.";
    }
    case "copyright_outdated": {
      const year = evidence.match(/(20\d{2})/)?.[1];
      return year
        ? `The footer on your website still shows ${year}, so it may be due a refresh.`
        : "Parts of your website look like they haven’t been updated in a while.";
    }
    case "not_https":
      return "Your website doesn’t use a secure https connection yet.";
    case "slow_website":
      return "Your website took several seconds to load when I visited.";
    default:
      return capWords(evidence.replace(/:\s*/g, " - "), 18);
  }
}

/** The strongest research finding for a lead, if any. */
export function strongestSignal<
  T extends { key: string; value: boolean; evidence?: string },
>(signals: T[]) {
  return signals
    .filter((item) => item.value && item.evidence?.trim())
    .sort((a, b) => signalPriority(a.key) - signalPriority(b.key))[0];
}
