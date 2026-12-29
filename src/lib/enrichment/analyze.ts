import type { NeedSignal } from "@/models/Lead";
import type { LeadDocument } from "@/models/Lead";
import type { NicheDocument } from "@/models/Niche";
import { detectSiteFeatures, featureForRule } from "@/lib/enrichment/features";
import { extractHighlights } from "@/lib/enrichment/highlights";
import { htmlToVisibleText } from "@/lib/enrichment/safe-website";

const GENERIC_EMAIL_NAMES = new Set([
  "admin",
  "appointments",
  "booking",
  "contact",
  "enquiries",
  "enquiry",
  "hello",
  "help",
  "info",
  "mail",
  "office",
  "reception",
  "sales",
  "service",
  "support",
  "team",
]);

const MANUAL_PROCESS_PHRASES = [
  "email us for a quote",
  "email your form back",
  "download the form",
  "print and return",
  "fax us",
  "send us a spreadsheet",
  "complete the pdf",
  "fill in the attached form",
];

const DIGITAL_WORKFLOW_TERMS = [
  "book online",
  "appointment",
  "request a quote",
  "get a quote",
  "track your",
  "tracking portal",
  "order online",
  "customer portal",
  "patient portal",
  "client portal",
  "student portal",
  "enroll online",
  "reserve a table",
  "make a reservation",
  "sign in",
  "log in",
];

type WebsitePageInput = { url: string; body: string };
type WebsiteFacts = {
  pages: WebsitePageInput[];
  hasViewport: boolean;
  elapsedMs: number;
};

export type LeadEnrichment = {
  websiteSnapshot?: string;
  email?: string;
  emailType?: "generic" | "personal";
  emailSourceUrl?: string;
  contactName?: string;
  contactRole?: string;
  detectedTools: string[];
  siteHighlights: string[];
  needSignals: NeedSignal[];
  score: number;
};

function matchTerm(text: string, terms: string[]) {
  return terms.find((term) => term && text.includes(term.toLocaleLowerCase("en")));
}

function addSignal(signals: NeedSignal[], key: string, evidence: string) {
  if (signals.some((signal) => signal.key === key)) return;
  signals.push({ key, value: true, evidence: evidence.slice(0, 500) });
}

function cleanEmail(value: string) {
  const email = value
    .trim()
    .replace(/^mailto:/i, "")
    .split(/[?\s]/)[0]
    .replace(/^[<([{"']+|[>),;:.!?\]}"']+$/g, "")
    .toLowerCase();
  if (
    email.length > 254 ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(
      email,
    )
  ) {
    return null;
  }
  return email;
}

export function emailTypeFor(email: string) {
  const localPart = email.split("@")[0].split("+")[0].replace(/[._-]/g, "");
  return GENERIC_EMAIL_NAMES.has(localPart) ? "generic" : "personal";
}

function findPublishedEmail(pages: WebsitePageInput[]) {
  const candidates: { email: string; sourceUrl: string }[] = [];
  for (const page of pages) {
    const htmlWithoutActiveContent = page.body.replace(
      /<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
      " ",
    );
    const mailtoMatches = htmlWithoutActiveContent.matchAll(
      /href\s*=\s*["']mailto:([^"']+)["']/gi,
    );
    for (const match of mailtoMatches) {
      try {
        const decoded = decodeURIComponent(match[1]);
        const email = cleanEmail(decoded);
        if (email) candidates.push({ email, sourceUrl: page.url });
      } catch {
        // Ignore malformed links and continue using visible addresses.
      }
    }

    const visibleText = htmlToVisibleText(htmlWithoutActiveContent);
    for (const match of visibleText.matchAll(
      /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
    )) {
      const email = cleanEmail(match[0]);
      if (email) candidates.push({ email, sourceUrl: page.url });
    }
  }

  const unique = [
    ...new Map(candidates.map((candidate) => [candidate.email, candidate])).values(),
  ];
  return unique.sort((left, right) =>
    emailTypeFor(left.email).localeCompare(emailTypeFor(right.email)),
  )[0];
}

function findNamedContact(text: string) {
  const match = text.match(
    /\b(Founder|Owner|Director|Principal|Dr\.?|Doctor)\s*(?:is|:|\-|—)?\s*([A-Z][A-Za-z’'-]+(?:\s+[A-Z][A-Za-z’'-]+){0,2})/,
  );
  if (!match) return undefined;
  const name = match[2].trim();
  if (/^(the|our|your|and|for|with|at|in|we|you|this|that)$/i.test(name))
    return undefined;
  return { name: name.slice(0, 120), role: match[1].replace(/\.$/, "") };
}

function copyrightYear(text: string) {
  const matches = [
    ...text.matchAll(/(?:©|\bcopyright\b)\s*(?:\d{4}\s*[-–]\s*)?(20\d{2})/gi),
  ];
  const years = matches.map((match) => Number(match[1])).filter((year) => year > 1900);
  return years.length ? Math.max(...years) : undefined;
}

function currentWebsiteSignals(niche: NicheDocument, facts: WebsiteFacts) {
  const allText = facts.pages
    .map((page) => htmlToVisibleText(page.body))
    .join("\n")
    .toLocaleLowerCase("en");
  // Raw HTML too: booking and ordering usually live in links and widgets.
  const rawHtml = facts.pages
    .map((page) => page.body)
    .join("\n")
    .toLocaleLowerCase("en");
  const site = detectSiteFeatures(facts.pages);
  const signals: NeedSignal[] = [];
  const tools = niche.knownToolsToDetect.filter((tool) => {
    const name = tool.toLocaleLowerCase("en");
    return allText.includes(name) || rawHtml.includes(name.replace(/\s+/g, ""));
  });
  for (const feature of site.features) {
    const label = `${feature[0].toUpperCase()}${feature.slice(1)}: ${site.evidence[feature] ?? "found"}`;
    if (tools.length < 20) tools.push(label.slice(0, 120));
  }

  if (
    !site.thin &&
    !site.features.size &&
    !matchTerm(allText, DIGITAL_WORKFLOW_TERMS) &&
    !matchTerm(rawHtml, DIGITAL_WORKFLOW_TERMS)
  ) {
    addSignal(
      signals,
      "no_online_workflow_found",
      "No booking, ordering, quote, tracking, enrollment, or customer-portal flow was visible on the pages inspected.",
    );
  }
  if (!facts.hasViewport) {
    addSignal(
      signals,
      "no_mobile_viewport",
      "The homepage did not expose a mobile viewport declaration.",
    );
  }
  const year = copyrightYear(allText);
  if (year !== undefined && year < new Date().getFullYear() - 3) {
    addSignal(
      signals,
      "copyright_outdated",
      `The latest visible copyright year was ${year}.`,
    );
  }
  if (facts.elapsedMs >= 4_000) {
    addSignal(
      signals,
      "slow_website",
      `The website research request took ${(facts.elapsedMs / 1000).toFixed(1)} seconds.`,
    );
  }

  const manualPhrase = matchTerm(allText, MANUAL_PROCESS_PHRASES);
  if (manualPhrase) {
    addSignal(
      signals,
      "manual_process_language",
      `The inspected pages include “${manualPhrase}”.`,
    );
  }

  for (const rule of niche.needSignalRules) {
    // A site we couldn't read properly can't be said to lack anything.
    if (site.thin) break;
    const feature = featureForRule(rule.key, rule.label);
    if (feature && site.features.has(feature)) continue;
    // Fine dining and steakhouses don't do online ordering; don't suggest it.
    if (feature === "ordering" && site.upscaleDining) continue;
    // Service menus and prices usually live inside the booking or ordering
    // tool (Square, Booksy, Fresha, Uber Eats…), which we can't see into.
    if (
      /menu|price|pricing|service|treatment|rates/i.test(`${rule.key} ${rule.label}`) &&
      (site.features.has("booking") || site.features.has("ordering"))
    )
      continue;
    if (!matchTerm(allText, rule.terms) && !matchTerm(rawHtml, rule.terms)) {
      addSignal(
        signals,
        `missing_${rule.key}`,
        `No visible signs of ${rule.label.toLocaleLowerCase("en")} were found on the pages inspected.`,
      );
    }
  }

  return { signals, tools, allText };
}

export function scoreLead(
  lead: Pick<LeadDocument, "emailStatus" | "emailType" | "contactName" | "status">,
  niche: NicheDocument,
  signals: NeedSignal[],
) {
  const hasMissingFeature = signals.some(
    (signal) =>
      signal.key.startsWith("missing_") ||
      signal.key === "no_online_workflow_found" ||
      signal.key === "no_website",
  );
  const hasSiteConcern = signals.some((signal) =>
    ["no_mobile_viewport", "copyright_outdated", "slow_website", "not_https"].includes(
      signal.key,
    ),
  );
  const hasReviewComplaint = signals.some((signal) => signal.key === "review_complaint");
  // A draft waiting for approval hasn't contacted anyone yet; re-checking its
  // research must not zero the score, or the lead can never be drafted again.
  const alreadyContacted = [
    "sent",
    "replied",
    "interested",
    "meeting_booked",
    "won",
    "not_interested",
    "unsubscribed",
    "bounced",
  ].includes(lead.status);

  let score = 0;
  if (hasMissingFeature) score += niche.scoreWeights.missingCoreFeature;
  if (hasSiteConcern) score += niche.scoreWeights.outdatedOrUnfriendlySite;
  if (hasReviewComplaint) score += niche.scoreWeights.reviewComplaints;
  if (lead.emailStatus === "valid" && lead.contactName)
    score += niche.scoreWeights.verifiedNamedContact;
  else if (lead.emailStatus === "valid" && lead.emailType === "generic")
    score += niche.scoreWeights.verifiedGenericEmail;
  if (alreadyContacted) score -= 100;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function analyzeLeadWebsite(
  lead: LeadDocument,
  niche: NicheDocument,
  facts: WebsiteFacts,
): LeadEnrichment {
  const { signals, tools, allText } = currentWebsiteSignals(niche, facts);
  if (lead.website && new URL(lead.website).protocol !== "https:") {
    addSignal(signals, "not_https", "The listed website did not use HTTPS.");
  }

  const snapshot = facts.pages
    .map((page) => `${page.url}\n${htmlToVisibleText(page.body)}`)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .slice(0, 4_000);
  const publishedEmail = lead.email ? undefined : findPublishedEmail(facts.pages);
  const namedContact = lead.contactName ? undefined : findNamedContact(allText);
  const score = scoreLead(lead, niche, signals);

  return {
    websiteSnapshot: snapshot,
    email: publishedEmail?.email,
    emailType: publishedEmail ? emailTypeFor(publishedEmail.email) : undefined,
    emailSourceUrl: publishedEmail?.sourceUrl,
    contactName: namedContact?.name,
    contactRole: namedContact?.role,
    detectedTools: tools,
    siteHighlights: extractHighlights(facts.pages, lead.companyName),
    needSignals: signals,
    score,
  };
}

export function analyzeLeadWithoutWebsite(
  lead: LeadDocument,
  niche: NicheDocument,
): LeadEnrichment {
  const signals: NeedSignal[] = [
    {
      key: "no_website",
      value: true,
      evidence: "No public website was listed for this business.",
    },
  ];
  return {
    detectedTools: [],
    siteHighlights: [],
    needSignals: signals,
    score: scoreLead(lead, niche, signals),
  };
}
