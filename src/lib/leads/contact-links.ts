// Links that help the owner look up a business's public contact details by hand.
// They only open searches in the owner's own browser; nothing is scraped.
// Client-safe (no server imports).

type LinkInput = { companyName: string; city?: string; country?: string };

export type ContactSearchLink = { key: string; label: string; href: string };

export function contactSearchLinks(lead: LinkInput): ContactSearchLink[] {
  const place = [lead.city, lead.country].filter(Boolean).join(" ");
  const nameAndPlace = `${lead.companyName} ${place}`.trim();
  const quotedName = `"${lead.companyName}" ${lead.city ?? ""}`.trim();
  const google = (query: string) =>
    `https://www.google.com/search?q=${encodeURIComponent(query)}`;

  return [
    { key: "google", label: "Search Google", href: google(`${nameAndPlace} email`) },
    {
      key: "maps",
      label: "Google Maps",
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nameAndPlace)}`,
    },
    {
      key: "facebook",
      label: "Facebook",
      href: `https://www.facebook.com/search/pages/?q=${encodeURIComponent(nameAndPlace)}`,
    },
    {
      key: "instagram",
      label: "Instagram",
      href: google(`site:instagram.com ${quotedName}`),
    },
    {
      key: "directories",
      label: "Business directories",
      href: google(`${quotedName} (site:vconnect.com OR site:businesslist.com.ng)`),
    },
  ];
}

const CALLING_CODES: Record<string, string> = {
  // Africa
  nigeria: "234",
  ghana: "233",
  "south africa": "27",
  kenya: "254",
  egypt: "20",
  morocco: "212",
  tanzania: "255",
  uganda: "256",
  rwanda: "250",
  zambia: "260",
  zimbabwe: "263",
  cameroon: "237",
  "ivory coast": "225",
  "côte d'ivoire": "225",
  senegal: "221",
  ethiopia: "251",
  botswana: "267",
  namibia: "264",
  mauritius: "230",
  // Europe
  "united kingdom": "44",
  uk: "44",
  england: "44",
  scotland: "44",
  wales: "44",
  ireland: "353",
  germany: "49",
  france: "33",
  netherlands: "31",
  belgium: "32",
  luxembourg: "352",
  spain: "34",
  portugal: "351",
  italy: "39",
  switzerland: "41",
  austria: "43",
  sweden: "46",
  norway: "47",
  denmark: "45",
  finland: "358",
  iceland: "354",
  poland: "48",
  "czech republic": "420",
  czechia: "420",
  hungary: "36",
  romania: "40",
  greece: "30",
  cyprus: "357",
  malta: "356",
  estonia: "372",
  latvia: "371",
  lithuania: "370",
  // Americas
  "united states": "1",
  usa: "1",
  "united states of america": "1",
  canada: "1",
  mexico: "52",
  brazil: "55",
  argentina: "54",
  colombia: "57",
  chile: "56",
  peru: "51",
  jamaica: "1",
  // Asia, Middle East, Oceania
  "united arab emirates": "971",
  uae: "971",
  "saudi arabia": "966",
  qatar: "974",
  kuwait: "965",
  bahrain: "973",
  oman: "968",
  israel: "972",
  turkey: "90",
  türkiye: "90",
  india: "91",
  pakistan: "92",
  bangladesh: "880",
  "sri lanka": "94",
  singapore: "65",
  malaysia: "60",
  indonesia: "62",
  philippines: "63",
  thailand: "66",
  vietnam: "84",
  "hong kong": "852",
  japan: "81",
  "south korea": "82",
  china: "86",
  australia: "61",
  "new zealand": "64",
};

/** Each phone number in a listing field that may hold several. */
export function phoneParts(phone?: string) {
  return (phone ?? "")
    .split(/[;,/]|\s+or\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * International digits for wa.me, or undefined when the number can't be
 * normalised confidently (we never guess a country code).
 */
export function whatsappDigits(phone?: string, country?: string) {
  const first = phoneParts(phone)[0];
  if (!first) return undefined;
  const hasPlus = first.startsWith("+");
  let digits = first.replace(/\D/g, "");
  if (!digits) return undefined;
  if (digits.startsWith("00")) return digits.slice(2);
  if (hasPlus) return digits;

  const code = CALLING_CODES[country?.trim().toLowerCase() ?? ""];
  if (!code) return undefined;
  if (digits.startsWith(code) && digits.length > code.length + 7) return digits;
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits.length >= 7 ? `${code}${digits}` : undefined;
}
