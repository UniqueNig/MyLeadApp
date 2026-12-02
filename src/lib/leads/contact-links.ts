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
  nigeria: "234",
  ghana: "233",
  "south africa": "27",
  kenya: "254",
};

/**
 * International digits for wa.me, or undefined when the number can't be
 * normalised confidently (we never guess a country code).
 */
export function whatsappDigits(phone?: string, country?: string) {
  const first = phone?.split(/[;,/]/)[0]?.trim();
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
