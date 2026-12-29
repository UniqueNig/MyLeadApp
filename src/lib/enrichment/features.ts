// What a business's website already lets customers do. Reads the raw HTML
// (links, buttons, embedded booking widgets, structured data), not only the
// visible text, because most booking and ordering is a "Book now" button that
// opens Square, Booksy, OpenTable and the like. A "missing feature" finding is
// only allowed when none of this is found, since telling a business it lacks
// something it has is the fastest way to lose them.

export type SiteFeature = "booking" | "reservations" | "ordering" | "quote" | "portal";

type Page = { url: string; body: string };

export type SiteFeatures = {
  features: Set<SiteFeature>;
  /** What showed each feature, for the lead's research notes. */
  evidence: Partial<Record<SiteFeature, string>>;
  /** Fine dining, steakhouses and similar: no online ordering pitches. */
  upscaleDining: boolean;
  /** Too little readable content to judge what the site lacks. */
  thin: boolean;
};

const PROVIDERS: Record<SiteFeature, string[]> = {
  booking: [
    "square.site/book",
    "squareup.com/appointments",
    "app.squareup.com/appointments",
    "book.squareup.com",
    "booksy.com",
    "fresha.com",
    "vagaro.com",
    "mindbodyonline.com",
    "mindbody.io",
    "glossgenius.com",
    "schedulicity.com",
    "styleseat.com",
    "joinblvd.com",
    "blvd.co",
    "phorest.com",
    "gettimely.com",
    "kitomba.com",
    "shortcutssoftware.com",
    "salonbiz.com",
    "zenoti.com",
    "treatwell.",
    "setmore.com",
    "acuityscheduling.com",
    "as.me/",
    "calendly.com",
    "simplybook.",
    "bookeo.com",
    "youcanbook.me",
    "picktime.com",
    "appointy.com",
    "janeapp.com",
    "jane.app",
    "cliniko.com",
    "nookal.com",
    "halaxy.com",
    "zocdoc.com",
    "doctolib.",
    "practo.com",
    "healthengine.com.au",
    "hotdoc.com.au",
    "nexhealth.com",
    "localmed.com",
    "glofox.com",
    "wellnessliving.com",
    "marianatek.com",
    "clubready.com",
    "pike13.com",
    "momence.com",
    "arketa.co",
    "zenplanner.com",
    "wodify.com",
    "pushpress.com",
    "gymmaster.com",
    "classpass.com",
    "booker.com",
    "salonist.io",
    "booksteam.com",
    "tidycal.com",
    "cal.com/",
    "hubspot.com/meetings",
    "meetings.hubspot.com",
    "zoho.com/bookings",
    "bookings.zoho",
    "outlook.office365.com/owa/calendar",
    "book.housecallpro.com",
    "jobber.com",
    "servicetitan.com",
  ],
  reservations: [
    "opentable.",
    "resy.com",
    "sevenrooms.com",
    "exploretock.com",
    "tock.com",
    "quandoo.",
    "thefork.",
    "resdiary.com",
    "tablein.com",
    "nowbookit.com",
    "bookatable.",
    "yelp.com/reservations",
    "dineplan.com",
    "eveve.com",
    "obeeapp.com",
    "tablecheck.com",
    "chope.co",
    "eatapp.co",
    "bookenda.com",
    "formitable.com",
    "zenchef.com",
    "guestonline.",
    "covermanager.com",
    "tableagent.com",
    "restaurantlogin.com",
    "bookings.resdiary",
    "booking.com",
    "airbnb.",
    "cloudbeds.com",
    "littlehotelier.com",
    "siteminder.com",
    "beds24.com",
    "lodgify.com",
    "mews.com",
  ],
  ordering: [
    "ubereats.com",
    "doordash.com",
    "deliveroo.",
    "grubhub.com",
    "menulog.",
    "just-eat.",
    "justeat.",
    "foodpanda.",
    "glovoapp.com",
    "talabat.com",
    "jahez.net",
    "food.bolt.eu",
    "chownow.com",
    "toasttab.com",
    "order.online",
    "slicelife.com",
    "gloriafood.com",
    "flipdish.",
    "olo.com",
    "ritual.co",
    "mrdfood.com",
    "chowdeck.com",
    "heyfood.",
    "wolt.com",
    "skipthedishes.com",
    "postmates.com",
    "squareup.com/store",
    "square.site/store",
    "shopify.com",
    "myshopify.com",
    "wix.com/stores",
    "ecwid.com",
    "woocommerce",
  ],
  quote: [
    "typeform.com",
    "jotform.com",
    "forms.gle",
    "docs.google.com/forms",
    "tally.so",
    "hsforms.com",
    "formstack.com",
    "cognitoforms.com",
  ],
  portal: [],
};

/** Phrases in link, button and visible text that show each feature. */
const PHRASES: Record<SiteFeature, RegExp> = {
  booking:
    /\b(book(ing)?s?\s+(now|online|here|today|in|an?\s+(appointment|consult(ation)?|session|class|visit|treatment|service|call|lesson|tour|trial))|book\s+(your|my|with|a)\b|online\s+booking|book\s+[A-Z][a-z]+|schedule\s+(an?\s+)?(appointment|visit|consult|call|service)|make\s+an?\s+appointment|request\s+an?\s+appointment|appointments?\s+(online|available)|class\s+schedule|book\s+a\s+class)\b/i,
  reservations:
    /\b(reserv(e|ation|ations)|book\s+(a|your)\s+table|table\s+booking|book\s+(a\s+)?room|check\s+availability|book\s+your\s+stay)\b/i,
  ordering:
    /\b(order\s+(now|online|here|ahead|for\s+(pick\s?up|delivery|collection))|online\s+order(ing)?|order\s+delivery|start\s+(your\s+)?order|add\s+to\s+(cart|basket|bag)|shop\s+now|checkout)\b/i,
  quote:
    /\b((get|request|ask\s+for)\s+(a|an|your)\s+(free\s+)?(quote|estimate)|free\s+(quote|estimate)|quote\s+request)\b/i,
  portal:
    /\b(client|customer|patient|student|parent|member)\s+(portal|login|area)|\bmy\s+account\b|\btrack\s+(your|my)\s+(order|shipment|parcel)/i,
};

const UPSCALE_DINING =
  /\b(steak\s?house|fine\s+dining|degustation|tasting\s+menu|chef'?s\s+table|sommelier|dress\s+code|omakase|michelin|wine\s+pairing|premium\s+steak|dry[-\s]aged|private\s+dining)\b/i;

function decodeEntities(text: string) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ");
}

/** Every href, src, action and iframe address in the page. */
function addresses(html: string) {
  return [...html.matchAll(/\b(?:href|src|action|data-url|data-href)\s*=\s*["']([^"']+)["']/gi)]
    .map((match) => decodeEntities(match[1]).toLocaleLowerCase("en"));
}

/** Text inside links and buttons, plus button values and aria labels. */
function actionTexts(html: string) {
  const texts: string[] = [];
  for (const match of html.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    const inner = match[3].replace(/<[^>]+>/g, " ");
    const label = match[2].match(/aria-label\s*=\s*["']([^"']+)["']/i)?.[1] ?? "";
    texts.push(decodeEntities(`${inner} ${label}`).replace(/\s+/g, " ").trim());
  }
  for (const match of html.matchAll(/<input\b[^>]*\bvalue\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    texts.push(decodeEntities(match[1]));
  }
  return texts.filter(Boolean);
}

/** Schema.org data such as "acceptsReservations": "True" or an order action. */
function structuredData(html: string) {
  const blocks = [
    ...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi),
  ].map((match) => match[1]);
  return blocks.join("\n").toLocaleLowerCase("en");
}

function visibleText(html: string) {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function detectSiteFeatures(pages: Page[]): SiteFeatures {
  const features = new Set<SiteFeature>();
  const evidence: SiteFeatures["evidence"] = {};
  const mark = (feature: SiteFeature, why: string) => {
    if (features.has(feature)) return;
    features.add(feature);
    evidence[feature] = why.slice(0, 200);
  };

  let readableLength = 0;
  let upscaleDining = false;
  for (const page of pages) {
    const html = page.body;
    const links = addresses(html);
    for (const feature of Object.keys(PROVIDERS) as SiteFeature[]) {
      const provider = PROVIDERS[feature].find((domain) =>
        links.some((link) => link.includes(domain)),
      );
      if (provider) mark(feature, `Links to ${provider.replace(/[./]+$/, "")} on ${page.url}`);
    }
    // Links to the site's own booking or ordering pages.
    for (const link of links) {
      if (/\/(book|booking|bookings|book-now|appointments?|schedule)(\/|$|\?|#|\.)/.test(link))
        mark("booking", `Links to a booking page (${link.slice(0, 80)})`);
      if (/\/(reservations?|reserve|book-a-table|table-booking)(\/|$|\?|#|-|\.)/.test(link))
        mark("reservations", `Links to a reservations page (${link.slice(0, 80)})`);
      if (/\/(order|order-online|online-ordering|shop|store|cart)(\/|$|\?|#|\.)/.test(link))
        mark("ordering", `Links to an ordering page (${link.slice(0, 80)})`);
      if (/\/(quote|get-a-quote|request-a-quote|estimate)(\/|$|\?|#|\.)/.test(link))
        mark("quote", `Links to a quote page (${link.slice(0, 80)})`);
      if (/\/(login|log-in|signin|sign-in|portal|my-account|account)(\/|$|\?|#|\.)/.test(link))
        mark("portal", `Links to a sign-in page (${link.slice(0, 80)})`);
    }

    const buttons = actionTexts(html);
    const text = visibleText(html);
    readableLength += text.length;
    for (const feature of Object.keys(PHRASES) as SiteFeature[]) {
      const source = [...buttons, text].find((item) => PHRASES[feature].test(item));
      if (source) {
        const phrase = source.match(PHRASES[feature])?.[0] ?? source;
        mark(feature, `The site says “${phrase.trim().slice(0, 60)}”`);
      }
    }

    const data = structuredData(html);
    if (/"acceptsreservations"\s*:\s*("?true"?|"yes"|"https?:)/.test(data))
      mark("reservations", "The site's structured data says it accepts reservations");
    if (/"(orderaction|potentialaction)"[\s\S]{0,200}order/.test(data))
      mark("ordering", "The site's structured data has an order action");

    if (UPSCALE_DINING.test(text) || UPSCALE_DINING.test(data)) upscaleDining = true;
  }

  // Booking and reservations stand in for each other: a salon's "book now" and
  // a restaurant's "reserve" are the same thing to the customer.
  if (features.has("reservations") && !features.has("booking"))
    mark("booking", evidence.reservations ?? "Takes reservations");
  if (features.has("booking") && !features.has("reservations"))
    mark("reservations", evidence.booking ?? "Takes bookings");

  return { features, evidence, upscaleDining, thin: readableLength < 400 };
}

/** The feature a niche rule is about, from its key and label. */
export function featureForRule(key: string, label: string): SiteFeature | undefined {
  const text = `${key} ${label}`.toLocaleLowerCase("en");
  if (/order|deliver|takeaway|take-away|pick\s?up|shop|store|cart|checkout|e-?commerce/.test(text))
    return "ordering";
  if (/reserv|table/.test(text)) return "reservations";
  if (/book|appoint|schedul|class|session|consult|enrol/.test(text)) return "booking";
  if (/quote|estimate/.test(text)) return "quote";
  if (/portal|login|account|track/.test(text)) return "portal";
  return undefined;
}
