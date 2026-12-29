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
  if (!/[a-z]{3}/i.test(text) || text.includes(":") || UNWANTED.test(text)) return false;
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
  const name = companyName.trim().toLocaleLowerCase("en");
  const lower = text.toLocaleLowerCase("en").replace(/[.!?]+$/, "");
  if (name && (lower === name || lower === `welcome to ${name}`)) return false;
  return true;
}

function firstSentence(text: string) {
  return text.split(/(?<=[.!?])\s+/)[0] ?? text;
}

export function extractHighlights(pages: Page[], companyName: string) {
  const candidates: string[] = [];
  // The homepage says most about how the business sees itself.
  const ordered = [...pages].sort(
    (a, b) => Number(new URL(a.url).pathname !== "/") - Number(new URL(b.url).pathname !== "/"),
  );
  for (const page of ordered) {
    const html = page.body;
    const description =
      html.match(/<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]*content=["']([^"']+)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:name|property)=["'](?:og:)?description["']/i)?.[1];
    if (description) candidates.push(clean(firstSentence(decode(description))));
    for (const match of html.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
      candidates.push(clean(match[2]));
    }
  }
  const seen = new Set<string>();
  const highlights: string[] = [];
  for (const candidate of candidates) {
    const key = candidate.toLocaleLowerCase("en");
    if (seen.has(key) || !acceptable(candidate, companyName)) continue;
    seen.add(key);
    highlights.push(candidate);
    if (highlights.length >= 4) break;
  }
  return highlights;
}
