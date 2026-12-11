import { createHash } from "node:crypto";

import {
  DEFAULT_OSM_NOMINATIM_URL,
  DEFAULT_OSM_PHOTON_URL,
} from "@/lib/discovery/constants";
import { getAppEnv } from "@/lib/env";
import type { DiscoveredBusiness } from "@/lib/discovery/types";
import { GeocodeCache } from "@/models/GeocodeCache";
import type { NicheDocument } from "@/models/Niche";

const REQUEST_TIMEOUT_MS = 60_000;
const GEOCODER_TIMEOUT_MS = 15_000;
const NOMINATIM_MIN_INTERVAL_MS = 1_000;
const NOMINATIM_COOLDOWN_MS = 5 * 60_000;
const SEARCH_RADIUS_METERS = 5_000;
const OVERPASS_QUERY_TIMEOUT_SECONDS = 50;

declare global {
  // Keep the public geocoder below its one-request-per-second application limit in dev.
  var __fieldnoteLastNominatimRequestAt: number | undefined;
  var __fieldnoteLastPhotonRequestAt: number | undefined;
  var __fieldnoteNominatimCooldownUntil: number | undefined;
}

/** Enough listings to reach past the businesses saved by earlier searches. */
const MIN_LISTINGS = 300;

type Coordinates = { latitude: number; longitude: number; displayName: string };

type NominatimResult = {
  lat?: string;
  lon?: string;
  display_name?: string;
};

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: { name?: string; city?: string; state?: string; country?: string };
};

type PhotonResult = { features?: PhotonFeature[] };

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

type OverpassResult = { elements?: OverpassElement[]; remark?: string };

function normalizeLocationKey(city: string, country: string) {
  return createHash("sha256")
    .update(
      `${city.trim().toLocaleLowerCase("en")}\n${country.trim().toLocaleLowerCase("en")}`,
    )
    .digest("hex");
}

function appUserAgent() {
  const { APP_BASE_URL } = getAppEnv();
  return `FieldnoteLeadOutreach/0.1 (${APP_BASE_URL ?? "http://localhost:3000"})`;
}

function logMapServiceFailure(service: string, endpoint: URL | string, error: unknown) {
  const cause =
    error instanceof Error ? (error as Error & { cause?: unknown }).cause : undefined;
  const errorCode =
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    typeof cause.code === "string"
      ? cause.code
      : undefined;
  let host = "unknown";
  try {
    host = new URL(endpoint).host;
  } catch {
    // Avoid logging an invalid endpoint value that could contain configuration data.
  }
  console.error("Public map service request failed", {
    service,
    host,
    errorName: error instanceof Error ? error.name : "UnknownError",
    errorCode,
  });
}

async function inspectMapServiceResponse(response: Response) {
  let body = "";
  try {
    body = await response.clone().text();
  } catch {
    // Status-based classification below is still useful when the body is unavailable.
  }

  const normalizedBody = body.toLocaleLowerCase("en");
  const unknownToken = normalizedBody.match(
    /unknown\s+(type|operator)\s+["']?([a-z_]+)/i,
  );
  const category = /parse error|syntax error|unknown type|unknown operator/.test(
    normalizedBody,
  )
    ? "query_rejected"
    : /timed out|timeout|runtime error/.test(normalizedBody)
      ? "query_timed_out"
      : /too many requests|rate limit/.test(normalizedBody) || response.status === 429
        ? "rate_limited"
        : response.status === 400
          ? "request_rejected"
          : response.status === 502 || response.status === 504
            ? "upstream_gateway_timeout"
            : "upstream_http_error";

  const parserLine = body
    .replace(/<[^>]*>/g, " ")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => /parse error|syntax error|unknown type|unknown operator/i.test(line));
  const parserDetail = parserLine
    ?.match(
      /(?:parse error|syntax error|unknown type|unknown operator)\s*:?\s*([^\r\n]{1,100})/i,
    )?.[1]
    ?.replace(/[^\w\s.'"():=-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const hint = unknownToken
    ? `unknown_${unknownToken[1]}_${unknownToken[2]}`
    : category === "query_rejected"
      ? parserDetail
        ? `syntax_error: ${parserDetail}`
        : "syntax_error"
      : undefined;

  return { category, hint };
}

async function fetchMapService(
  service: "Nominatim" | "Photon" | "Overpass",
  endpoint: URL | string,
  init: RequestInit,
) {
  try {
    return await fetch(endpoint, init);
  } catch (error) {
    logMapServiceFailure(service, endpoint, error);
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error(
        service === "Overpass"
          ? "OpenStreetMap took too long to return results. Try fewer results or retry later."
          : "The public geocoder took too long to respond. Retry shortly.",
      );
    }
    throw new Error(
      service === "Overpass"
        ? "Could not connect to the OpenStreetMap search service. Retry shortly."
        : "Could not connect to the public geocoder. Retry shortly.",
    );
  }
}

async function honorGeocoderRateLimit(service: "Nominatim" | "Photon") {
  const lastRequestAt =
    service === "Nominatim"
      ? (globalThis.__fieldnoteLastNominatimRequestAt ?? 0)
      : (globalThis.__fieldnoteLastPhotonRequestAt ?? 0);
  const waitMs = NOMINATIM_MIN_INTERVAL_MS - (Date.now() - lastRequestAt);
  if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
  if (service === "Nominatim") {
    globalThis.__fieldnoteLastNominatimRequestAt = Date.now();
  } else {
    globalThis.__fieldnoteLastPhotonRequestAt = Date.now();
  }
}

async function saveCoordinates(city: string, country: string, coordinates: Coordinates) {
  const key = normalizeLocationKey(city, country);
  try {
    await GeocodeCache.updateOne(
      { key },
      { $set: { city, country, ...coordinates, cachedAt: new Date() } },
      { upsert: true },
    );
  } catch {
    // A simultaneous search may have filled this cache entry first.
  }
}

async function geocodeCity(city: string, country: string): Promise<Coordinates> {
  const key = normalizeLocationKey(city, country);
  const cached = await GeocodeCache.findOne({ key }).lean();
  if (cached && Date.now() - cached.cachedAt.getTime() < 30 * 24 * 60 * 60 * 1000) {
    return {
      latitude: cached.latitude,
      longitude: cached.longitude,
      displayName: cached.displayName,
    };
  }

  const env = getAppEnv();
  let coordinates: Coordinates | undefined;
  let photonConfirmedNoMatch = false;
  const nominatimOnCooldown =
    (globalThis.__fieldnoteNominatimCooldownUntil ?? 0) > Date.now();

  if (!nominatimOnCooldown) {
    const nominatimUrl = new URL(env.OSM_NOMINATIM_URL ?? DEFAULT_OSM_NOMINATIM_URL);
    nominatimUrl.searchParams.set("q", `${city}, ${country}`);
    nominatimUrl.searchParams.set("format", "jsonv2");
    nominatimUrl.searchParams.set("limit", "1");
    nominatimUrl.searchParams.set("addressdetails", "1");

    try {
      await honorGeocoderRateLimit("Nominatim");
      const response = await fetchMapService("Nominatim", nominatimUrl, {
        headers: {
          Accept: "application/json",
          "User-Agent": appUserAgent(),
        },
        signal: AbortSignal.timeout(GEOCODER_TIMEOUT_MS),
        cache: "no-store",
      });
      if (!response.ok) {
        const { category, hint } = await inspectMapServiceResponse(response);
        console.warn("Public map service returned an unsuccessful response", {
          service: "Nominatim",
          host: nominatimUrl.host,
          status: response.status,
          category,
          hint,
        });
        if ([429, 629].includes(response.status)) {
          globalThis.__fieldnoteNominatimCooldownUntil =
            Date.now() + NOMINATIM_COOLDOWN_MS;
        }
      } else {
        const results = (await response.json()) as NominatimResult[];
        const first = results[0];
        const latitude = Number(first?.lat);
        const longitude = Number(first?.lon);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
          coordinates = {
            latitude,
            longitude,
            displayName: (first?.display_name ?? `${city}, ${country}`).slice(0, 500),
          };
        }
      }
    } catch {
      // Fall through to Photon when the primary public geocoder is unreachable.
      globalThis.__fieldnoteNominatimCooldownUntil = Date.now() + NOMINATIM_COOLDOWN_MS;
    }
  }

  if (!coordinates) {
    const photonUrl = new URL(env.OSM_PHOTON_URL ?? DEFAULT_OSM_PHOTON_URL);
    photonUrl.searchParams.set("q", `${city}, ${country}`);
    photonUrl.searchParams.set("limit", "5");
    try {
      await honorGeocoderRateLimit("Photon");
      const response = await fetchMapService("Photon", photonUrl, {
        headers: {
          Accept: "application/geo+json, application/json",
          "User-Agent": appUserAgent(),
        },
        signal: AbortSignal.timeout(GEOCODER_TIMEOUT_MS),
        cache: "no-store",
      });
      if (!response.ok) {
        const { category, hint } = await inspectMapServiceResponse(response);
        console.warn("Public map service returned an unsuccessful response", {
          service: "Photon",
          host: photonUrl.host,
          status: response.status,
          category,
          hint,
        });
      } else {
        const result = (await response.json()) as PhotonResult;
        const features = result.features ?? [];
        const validFeatures = features.filter((feature) => {
          const point = feature.geometry?.coordinates;
          return Boolean(point && Number.isFinite(point[0]) && Number.isFinite(point[1]));
        });
        const countryMatch = validFeatures.find(
          (feature) =>
            feature.properties?.country?.toLocaleLowerCase("en") ===
            country.trim().toLocaleLowerCase("en"),
        );
        const feature = countryMatch ?? validFeatures[0];
        if (feature) {
          const [longitude, latitude] = feature.geometry!.coordinates!;
          const label = [
            feature.properties?.name,
            feature.properties?.city,
            feature.properties?.state,
            feature.properties?.country,
          ]
            .filter(Boolean)
            .join(", ");
          coordinates = {
            latitude,
            longitude,
            displayName: (label || `${city}, ${country}`).slice(0, 500),
          };
        } else {
          photonConfirmedNoMatch = true;
        }
      }
    } catch {
      // The user-facing error below avoids exposing provider internals.
    }
  }

  if (!coordinates) {
    throw new Error(
      photonConfirmedNoMatch
        ? "No matching city was found. Check the city and country, then try again."
        : "Public location lookup is temporarily unavailable. Wait a few minutes and retry.",
    );
  }

  await saveCoordinates(city, country, coordinates);
  return coordinates;
}

function buildOverpassQuery(
  niche: NicheDocument,
  coordinates: Coordinates,
  limit: number,
) {
  const tags = [...new Set(niche.osmTagFilters)];
  if (tags.length === 0) {
    throw new Error("Add OpenStreetMap tag filters to this niche before searching.");
  }

  const clauses = tags.map((filter) => {
    const separator = filter.indexOf("=");
    const key = filter.slice(0, separator);
    const value = filter.slice(separator + 1);
    return `nwr["${key}"="${value}"](around:${SEARCH_RADIUS_METERS},${coordinates.latitude},${coordinates.longitude});`;
  });
  const outputLimit = Math.min(500, Math.max(limit * 6, MIN_LISTINGS));
  return `[out:json][timeout:${OVERPASS_QUERY_TIMEOUT_SECONDS}][maxsize:25000000];\n(${clauses.join("\n")});\nout center tags qt ${outputLimit};`;
}

function normalizeWebsite(value?: string) {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) return undefined;
    return url.toString().slice(0, 2048);
  } catch {
    return undefined;
  }
}

function normalizeListingEmail(value?: string) {
  if (!value) return undefined;
  for (const part of value.split(/[;,]/)) {
    const candidate = part
      .trim()
      .replace(/^mailto:/i, "")
      .toLowerCase();
    if (candidate.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function firstTag(tags: Record<string, string>, ...keys: string[]) {
  for (const key of keys) {
    const value = tags[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

function businessFromElement(
  element: OverpassElement,
  country: string,
): DiscoveredBusiness | null {
  const tags = element.tags ?? {};
  const companyName = firstTag(tags, "name", "brand", "operator");
  if (!companyName) return null;

  const street = [tags["addr:housenumber"], tags["addr:street"]]
    .filter(Boolean)
    .join(" ");
  const locality = firstTag(
    tags,
    "addr:city",
    "addr:town",
    "addr:village",
    "addr:suburb",
  );
  const postcode = firstTag(tags, "addr:postcode");
  const address = [street, postcode].filter(Boolean).join(", ");
  const email = normalizeListingEmail(
    firstTag(tags, "contact:email", "email", "healthcare:email"),
  );

  return {
    placeId: `osm:${element.type}:${element.id}`,
    companyName: companyName.slice(0, 160),
    website: normalizeWebsite(firstTag(tags, "website", "contact:website", "url")),
    email,
    emailSourceUrl: email
      ? `https://www.openstreetmap.org/${element.type}/${element.id}`
      : undefined,
    address: address ? address.slice(0, 240) : undefined,
    city: locality?.slice(0, 120),
    country,
    phone: firstTag(tags, "phone", "contact:phone")?.slice(0, 60),
    isChain: Boolean(tags["brand:wikidata"]),
  };
}

/** How reachable a listing is. 0 means it isn't worth a place in a daily search. */
export function contactRank(business: DiscoveredBusiness) {
  if (business.isChain) return 0;
  return (business.email ? 4 : 0) + (business.website ? 2 : 0) + (business.phone ? 1 : 0);
}

const OVERPASS_BASE = "https://ovp.dresel.systems";
// Worldwide public instance used when the regional server can't answer.
// Don't add overpass-api.de: its operators have banned queries from this project.
const WORLDWIDE_OVERPASS = ["https://maps.mail.ru/osm/tools/overpass/api/interpreter"];

/** Which regional extract covers a point. Rough boxes; fallbacks cover gaps. */
function overpassRegion({ latitude: lat, longitude: lon }: Coordinates) {
  if (lat < -10 && lon > 110) return "api-oc"; // Australia, New Zealand, Pacific
  if (lon < -30) {
    if (lat >= 7 && lat < 18.5 && lon > -92.5 && lon < -77.2) return "api-ca";
    if (
      lat >= 12.5 &&
      lat < 27 &&
      lon > -85 &&
      lon < -59 &&
      !(lat > 24.4 && lon < -79.9)
    ) {
      return "api-ca"; // Caribbean, but not Florida
    }
    return lat < 13 ? "api-sa" : "api-na";
  }
  // The Arabian peninsula and Middle East belong with Asia.
  if (lat > 12 && lon > 34 && lat < 42 && lon < 63) return "api-as";
  if (lat < 37.5 && lon > -18 && lon < 52) return "api-af";
  if (lat >= 35 && lon <= 40) return "api"; // Europe
  return "api-as";
}

function overpassEndpointsFor(coordinates: Coordinates, configured?: string) {
  const regional = `${OVERPASS_BASE}/${overpassRegion(coordinates)}/interpreter`;
  return [
    ...new Set([regional, ...WORLDWIDE_OVERPASS, ...(configured ? [configured] : [])]),
  ];
}

async function queryOverpass(endpoint: string, data: string): Promise<OverpassResult> {
  const response = await fetchMapService("Overpass", endpoint, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      "User-Agent": appUserAgent(),
    },
    body: new URLSearchParams({ data }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    const { category, hint } = await inspectMapServiceResponse(response);
    let host = "unknown";
    try {
      host = new URL(endpoint).host;
    } catch {
      // Avoid logging an invalid endpoint value that could contain configuration data.
    }
    console.warn("Public map service returned an unsuccessful response", {
      service: "Overpass",
      host,
      status: response.status,
      category,
      hint,
    });
    throw new Error(
      response.status === 429 || response.status === 504
        ? "OpenStreetMap search is busy right now. Wait a little and retry."
        : "OpenStreetMap search is unavailable. Try again shortly.",
    );
  }

  const result = (await response.json()) as OverpassResult;
  // A refusal can arrive as a normal 200 reply. Without this check it would look
  // like a city with no businesses.
  if (!Array.isArray(result.elements)) {
    console.warn("Public map service refused the search", {
      service: "Overpass",
      host: new URL(endpoint).host,
    });
    throw new Error("The map search service refused this search.");
  }
  if (result.remark) {
    throw new Error(
      "The map search reached a public-service limit. Wait before trying again.",
    );
  }
  return result;
}

/**
 * Businesses around a city, ones with a public contact route first. It can
 * return more than `maxResults`: the caller knows which are already saved, so it
 * decides which new ones to keep. Pass `point` when the location is known, so no
 * geocoder is needed.
 */
export async function searchOpenStreetMap(
  niche: NicheDocument,
  city: string,
  country: string,
  maxResults: number,
  point?: { latitude: number; longitude: number },
) {
  let coordinates: Coordinates;
  if (point) {
    coordinates = {
      latitude: point.latitude,
      longitude: point.longitude,
      displayName: `${city}, ${country}`,
    };
    // Sending reads this cache to work out the recipient's time zone.
    await saveCoordinates(city, country, coordinates);
  } else {
    coordinates = await geocodeCity(city, country);
  }
  const { OSM_OVERPASS_URL } = getAppEnv();
  const query = buildOverpassQuery(niche, coordinates, maxResults);

  // Regional server first, then worldwide fallbacks. A regional extract that
  // doesn't cover the area answers with no elements, so an empty answer also
  // moves on to the next server.
  let result: OverpassResult | null = null;
  let lastError: Error | null = null;
  for (const endpoint of overpassEndpointsFor(coordinates, OSM_OVERPASS_URL)) {
    try {
      const answer = await queryOverpass(endpoint, query);
      result = answer;
      if (answer.elements?.length) break;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  if (!result) {
    throw (
      lastError ?? new Error("OpenStreetMap search is unavailable. Try again shortly.")
    );
  }

  const unique = new Map<string, DiscoveredBusiness>();
  for (const element of result.elements ?? []) {
    const business = businessFromElement(element, country);
    if (business) unique.set(business.placeId, business);
  }

  // Published email first, then official website, then phone. Sort is stable,
  // so map order is preserved within each group.
  const businesses = [...unique.values()].sort((a, b) => contactRank(b) - contactRank(a));

  return {
    businesses,
    searchedLocation: coordinates.displayName,
  };
}
