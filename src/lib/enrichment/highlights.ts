// Short, real lines from a business's own website (its tagline, headline, or
// description) that an email can quote, so each email shows the business it
// was written for. Only text the business published is kept; nothing is
// rewritten or invented.

type Page = { url: string; body: string };

const GENERIC =
  /^(home|homepage|welcome|welcome to .{0,40}|about|about us|contact|contact us|menu|menus|our menu|our services|services|our team|team|our story|story|gallery|photos|testimonials|reviews|faq|faqs|blog|news|book now|book online|shop|store|location|locations|find us|hours|opening hours|get in touch|follow us|subscribe|newsletter|sign up|cart|login|log in|search|events|careers|jobs|privacy policy|terms|links|more|learn more|read more|view more|click here|pricing|prices|our work|portfolio|products|specials|offers|instagram|facebook)$/i;

const UNWANTED =
  /cookie|privacy|javascript|browser|copyright|©|lorem|ipsum|404|not found|page not|https?:|www\.|@|\d{3}[\s-]?\d{3}|sign in|password|subscribe|newsletter|cart is empty|skip to/i;

const NAMED: Record<string, string> = {
  eacute: "é", egrave: "è", ecirc: "ê", aacute: "á", agrave: "à", acirc: "â",
  iacute: "í", oacute: "ó", ocirc: "ô", uacute: "ú", ccedil: "ç", ntilde: "ñ",
  auml: "ä", ouml: "ö", uuml: "ü", szlig: "ß", Eacute: "É",
};

function decode(text: string) {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (entity, name: string) => NAMED[name] ?? entity)
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;|&#8217;|&rsquo;/g, "’")
    .replace(/&quot;|&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&[a-z]+;|&#\d+;/gi, " ");
}

function clean(raw: string) {
  let text = decode(raw.replace(/<[^>]+>/g, " "))
    .replace(/["“”]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .trim()
    .replace(/[\s,;–—-]+$/, "");
  // "STEAK. CRAFT. SIMPLICITY" reads as shouting when quoted.
  if (text.length > 4 && text === text.toUpperCase() && /[A-Z]/.test(text)) {
    text = text
      .toLowerCase()
      .replace(/(^|[.!?]\s+)([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase());
  }
  return text;
}

function acceptable(text: string, companyName: string) {
  const words = text.split(/\s+/).length;
  if (words < 3 || words > 14 || text.length < 12 || text.length > 95) return false;
  if (!/[a-z]{3}/i.test(text) || /[:|\uFFFD]/.test(text) || UNWANTED.test(text)) return false;
  // Shouting runs ("PREMIER PACKAGED OFFICES Work close") read badly quoted.
  if (/(\b\p{Lu}{3,}\b[\s,.'’]*){3,}/u.test(text)) return false;
  if (GENERIC.test(text.replace(/[.!?]+$/, ""))) return false;
  // Cut-off sentences ("House No.") and unbalanced brackets read as broken.
  if ((text.match(/\(/g) ?? []).length !== (text.match(/\)/g) ?? []).length) return false;
  if (/\b(no|st|rd|ave|mr|mrs|dr|ltd|inc)\.$/i.test(text)) return false;
  // Dates, times and prices are event details, not how the business describes itself.
  if (
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(st|nd|rd|th)?\b|\b\d{1,2}(:\d{2})?\s?(am|pm)\b|\b(19|20)\d{2}\b|[$€£₦]\s?\d/i.test(
      text,
    )
  )
    return false;
  // Questions are FAQ headings, and buttons ("Explore our homes") or section
  // labels ("Our partners", "This holiday season") say nothing about them.
  if (text.includes("?") || CALL_TO_ACTION.test(text) || SECTION_LABEL.test(text)) return false;
  if (PAGE_PART.test(text) || /^\d/.test(text)) return false;
  // "Rob Smith – Dentist": a staff card, not how the business describes itself.
  if (/^\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+ [–—-] /u.test(text)) return false;
  if (SEASONAL.test(text)) return false;
  // A line that is only their own name, or the name plus an acronym, is not
  // something to compliment.
  const nameWords = new Set(wordsOf(companyName));
  const otherWords = wordsOf(text).filter((word) => !nameWords.has(word) && !FILLER.has(word));
  if (otherWords.length < 2) return false;
  return true;
}

const CALL_TO_ACTION =
  /^(explore|find|discover|visit|view|see|browse|meet|join|get|call|book|shop|check|read|learn|click|download|donate|give|register|apply|start|request|schedule|contact|follow|watch|enquire|order|reserve|try|take|let|make|choose|sign|subscribe|open|share|support|help|volunteer|become|refer|claim|grab|save|enjoy|experience)\b/i;
const SECTION_LABEL =
  /^(our|my|your|the people|the team|also|this|these|that|those|why|how|what|when|where|who|which|upcoming|latest|recent|featured|popular|related|other|more|all|frequently|most|about|things to|welcome|bem-vindo|bienvenue|bienvenido)\b/i;
const PAGE_PART =
  /\b(search|options|board of|directors|card|account|enrol|enroll|gallery|careers|vacanc|testimonials?|partners|sponsors|supporters|insights|blog|news|events?|suites?|floor ?plans?|to avoid|tips|guide|resources|downloads?|forms?|policy|policies)\b/i;
const SEASONAL =
  /\b(holiday|christmas|xmas|new year|easter|black friday|this season|sale|discount|special offers?|promo(tion)?s?|deals?|% off|monthly|limited time|starting from|january|february|march|april|june|july|august|september|october|november|december)\b|\d+\s?%/i;
const FILLER = new Set(["the", "a", "an", "of", "and", "for", "to", "in", "at", "on", "with", "by", "&", "we", "are", "is", "our", "us", "you", "your", "welcome"]);

function wordsOf(text: string) {
  return text
    .toLocaleLowerCase("en")
    .split(/[^\p{L}\p{N}&]+/u)
    .filter(Boolean);
}

function firstSentence(text: string) {
  return text.split(/(?<=[.!?])\s+/)[0] ?? text;
}

export function extractHighlights(pages: Page[], companyName: string) {
  // How the business describes itself comes first: the homepage description,
  // then its main heading, then smaller headings, then other pages. Emails
  // quote the first line, so the order matters more than the count.
  const candidates: { text: string; rank: number; order: number }[] = [];
  const add = (raw: string, rank: number) =>
    candidates.push({ text: clean(raw), rank, order: candidates.length });
  for (const page of pages) {
    const html = page.body;
    const offPage = new URL(page.url).pathname === "/" ? 0 : 4;
    const description =
      html.match(/<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]*content=["']([^"']+)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:name|property)=["'](?:og:)?description["']/i)?.[1];
    if (description) add(firstSentence(decode(description)), offPage);
    for (const match of html.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
      add(match[2], offPage + Number(match[1]));
    }
  }
  candidates.sort((a, b) => a.rank - b.rank || a.order - b.order);
  const seen = new Set<string>();
  const highlights: string[] = [];
  for (const { text: candidate } of candidates) {
    const key = candidate.toLocaleLowerCase("en");
    if (seen.has(key) || !acceptable(candidate, companyName)) continue;
    seen.add(key);
    highlights.push(candidate);
    if (highlights.length >= 4) break;
  }
  return highlights;
}
