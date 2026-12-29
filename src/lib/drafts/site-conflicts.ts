// Spots an email that offers something the business's website already seems
// to have ("online ordering" to a cafe that links to Uber Eats), so the owner
// can catch it before approving. Client-safe (no server imports).

const FEATURE_WORDS: Record<string, RegExp> = {
  Booking: /\bbook(ing|ings|ed)?\b|\bappointments?\b|\bschedul/i,
  Reservations: /\breserv(e|ation|ations)\b|\btables?\b/i,
  Ordering: /\border(s|ing)?\b|\btakeaway\b|\bdelivery\b|\bcheckout\b/i,
  Quote: /\bquotes?\b|\bestimates?\b/i,
  Portal: /\bportal\b|\blog ?in\b|\bmember area\b|\baccount\b/i,
};

/** detectedTools entries look like "Ordering: Links to ubereats on https://…". */
export function siteFeatures(detectedTools: string[]) {
  return detectedTools.flatMap((tool) => {
    const [name, ...rest] = tool.split(": ");
    return FEATURE_WORDS[name] ? [{ feature: name, evidence: rest.join(": ") || "found" }] : [];
  });
}

/** Features the email mentions that the website already appears to have. */
export function siteConflicts(emailBody: string, detectedTools: string[]) {
  // Only the message itself, not the signature and unsubscribe footer.
  const message = emailBody.split(/\n\s*If this isn’t relevant|\nUnsubscribe/i)[0];
  const seen = new Set<string>();
  return siteFeatures(detectedTools).filter(({ feature }) => {
    if (seen.has(feature) || !FEATURE_WORDS[feature].test(message)) return false;
    seen.add(feature);
    return true;
  });
}

/** Their homepage text as stored by research, without the page addresses. */
export function homepageText(websiteSnapshot: string | undefined, maxChars = 1200) {
  if (!websiteSnapshot) return "";
  const text = websiteSnapshot
    .split("\n")
    .filter((line) => !/^https?:\/\/\S+$/.test(line.trim()))
    .join("\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return text.length > maxChars ? `${text.slice(0, maxChars).trimEnd()}…` : text;
}

/** For display: one line per piece of evidence ("Booking / Reservations  The site says “Book now”"). */
export function groupedSiteFeatures(detectedTools: string[]) {
  const byEvidence = new Map<string, string[]>();
  for (const { feature, evidence } of siteFeatures(detectedTools)) {
    byEvidence.set(evidence, [...(byEvidence.get(evidence) ?? []), feature]);
  }
  return [...byEvidence].map(([evidence, features]) => ({ feature: features.join(" / "), evidence }));
}
