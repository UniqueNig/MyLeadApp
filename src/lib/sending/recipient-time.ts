// Works out a recipient's local time zone so emails arrive during their
// business hours. Uses the lead's country, and for countries that span several
// time zones, the longitude of the city (from the geocoding cache).

import { escapeRegex } from "@/lib/leads/normalize";
import { GeocodeCache } from "@/models/GeocodeCache";

const COUNTRY_TIME_ZONES: Record<string, string> = {
  // Africa
  nigeria: "Africa/Lagos",
  ghana: "Africa/Accra",
  "south africa": "Africa/Johannesburg",
  kenya: "Africa/Nairobi",
  egypt: "Africa/Cairo",
  morocco: "Africa/Casablanca",
  tanzania: "Africa/Dar_es_Salaam",
  uganda: "Africa/Kampala",
  rwanda: "Africa/Kigali",
  zambia: "Africa/Lusaka",
  zimbabwe: "Africa/Harare",
  cameroon: "Africa/Douala",
  "ivory coast": "Africa/Abidjan",
  "côte d'ivoire": "Africa/Abidjan",
  senegal: "Africa/Dakar",
  ethiopia: "Africa/Addis_Ababa",
  botswana: "Africa/Gaborone",
  namibia: "Africa/Windhoek",
  mauritius: "Indian/Mauritius",
  // Europe
  "united kingdom": "Europe/London",
  uk: "Europe/London",
  england: "Europe/London",
  scotland: "Europe/London",
  wales: "Europe/London",
  ireland: "Europe/Dublin",
  germany: "Europe/Berlin",
  france: "Europe/Paris",
  netherlands: "Europe/Amsterdam",
  belgium: "Europe/Brussels",
  luxembourg: "Europe/Luxembourg",
  spain: "Europe/Madrid",
  portugal: "Europe/Lisbon",
  italy: "Europe/Rome",
  switzerland: "Europe/Zurich",
  austria: "Europe/Vienna",
  sweden: "Europe/Stockholm",
  norway: "Europe/Oslo",
  denmark: "Europe/Copenhagen",
  finland: "Europe/Helsinki",
  iceland: "Atlantic/Reykjavik",
  poland: "Europe/Warsaw",
  "czech republic": "Europe/Prague",
  czechia: "Europe/Prague",
  hungary: "Europe/Budapest",
  romania: "Europe/Bucharest",
  greece: "Europe/Athens",
  cyprus: "Asia/Nicosia",
  malta: "Europe/Malta",
  estonia: "Europe/Tallinn",
  latvia: "Europe/Riga",
  lithuania: "Europe/Vilnius",
  // Americas
  "united states": "America/New_York",
  "united states of america": "America/New_York",
  usa: "America/New_York",
  canada: "America/Toronto",
  mexico: "America/Mexico_City",
  brazil: "America/Sao_Paulo",
  argentina: "America/Argentina/Buenos_Aires",
  colombia: "America/Bogota",
  chile: "America/Santiago",
  peru: "America/Lima",
  jamaica: "America/Jamaica",
  // Asia, Middle East, Oceania
  "united arab emirates": "Asia/Dubai",
  uae: "Asia/Dubai",
  "saudi arabia": "Asia/Riyadh",
  qatar: "Asia/Qatar",
  kuwait: "Asia/Kuwait",
  bahrain: "Asia/Bahrain",
  oman: "Asia/Muscat",
  israel: "Asia/Jerusalem",
  turkey: "Europe/Istanbul",
  türkiye: "Europe/Istanbul",
  india: "Asia/Kolkata",
  pakistan: "Asia/Karachi",
  bangladesh: "Asia/Dhaka",
  "sri lanka": "Asia/Colombo",
  singapore: "Asia/Singapore",
  malaysia: "Asia/Kuala_Lumpur",
  indonesia: "Asia/Jakarta",
  philippines: "Asia/Manila",
  thailand: "Asia/Bangkok",
  vietnam: "Asia/Ho_Chi_Minh",
  "hong kong": "Asia/Hong_Kong",
  japan: "Asia/Tokyo",
  "south korea": "Asia/Seoul",
  china: "Asia/Shanghai",
  australia: "Australia/Sydney",
  "new zealand": "Pacific/Auckland",
};

type Point = { latitude: number; longitude: number };

/** Countries spanning several zones, split by longitude (rough but sufficient). */
function zoneByLocation(country: string, { latitude: lat, longitude: lon }: Point) {
  switch (country) {
    case "united states":
    case "united states of america":
    case "usa":
      if (lon < -150) return "Pacific/Honolulu";
      if (lon < -130 && lat > 50) return "America/Anchorage";
      if (lon < -114.5) return "America/Los_Angeles";
      if (lat < 37 && lon >= -114.8 && lon < -109) return "America/Phoenix";
      if (lon < -102) return "America/Denver";
      if (lon < -86.5) return "America/Chicago";
      return "America/New_York";
    case "canada":
      if (lon < -120) return "America/Vancouver";
      if (lon < -110) return "America/Edmonton";
      if (lon < -101.5) return "America/Regina";
      if (lon < -90) return "America/Winnipeg";
      if (lon < -64) return "America/Toronto";
      if (lon < -59 || lat < 46.5) return "America/Halifax";
      return "America/St_Johns";
    case "australia":
      if (lon < 129) return "Australia/Perth";
      if (lon < 138) return lat > -26 ? "Australia/Darwin" : "Australia/Adelaide";
      if (lat < -39.5) return "Australia/Hobart";
      return lat > -29 ? "Australia/Brisbane" : "Australia/Sydney";
    case "mexico":
      if (lon < -114) return "America/Tijuana";
      if (lon < -106) return "America/Mazatlan";
      return "America/Mexico_City";
    case "indonesia":
      if (lon < 114.5) return "Asia/Jakarta";
      return lon < 125 ? "Asia/Makassar" : "Asia/Jayapura";
    default:
      return undefined;
  }
}

/** The recipient's time zone, or the fallback when the country is unknown. */
export async function recipientTimeZone(
  lead: { country?: string; city?: string },
  fallback: string,
) {
  const country = lead.country?.trim().toLocaleLowerCase("en") ?? "";
  const base = COUNTRY_TIME_ZONES[country];
  if (!base) return fallback;
  if (
    lead.city &&
    [
      "united states",
      "united states of america",
      "usa",
      "canada",
      "australia",
      "mexico",
      "indonesia",
    ].includes(country)
  ) {
    const place = await GeocodeCache.findOne({
      city: new RegExp(`^${escapeRegex(lead.city.trim())}$`, "i"),
      country: new RegExp(`^${escapeRegex(lead.country!.trim())}$`, "i"),
    })
      .select({ latitude: 1, longitude: 1 })
      .lean();
    if (place) return zoneByLocation(country, place) ?? base;
  }
  return base;
}
