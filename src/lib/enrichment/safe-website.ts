import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import { getAppEnv } from "@/lib/env";

const SITE_BUDGET_MS = 10_000;
const MAX_HTML_BYTES = 1_000_000;
const MAX_ROBOTS_BYTES = 128_000;
const COMMON_PATHS = ["/contact", "/about", "/team", "/book", "/appointments"];

type RobotsRule = { allow: boolean; pattern: string };
type SafePage = {
  url: string;
  status: number;
  contentType: string;
  body: string;
  fetchedAt: number;
};
/** `origin` is where the site really lives, after any move between www and no www. */
type RobotsResult = { rules: RobotsRule[]; allowed: boolean; origin: string };
type EnrichedSitePages = {
  pages: SafePage[];
  hasViewport: boolean;
  elapsedMs: number;
};

declare global {
  var __fieldnoteRobotsCache:
    Map<string, { rules: RobotsRule[]; origin: string; loadedAt: number }> | undefined;
}

function isPrivateIPv4(address: string) {
  const parts = address.split(".").map(Number);
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return true;
  }
  const [first, second, third] = parts;
  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 192 && second === 0 && (third === 0 || third === 2)) ||
    (first === 192 && second === 88 && third === 99) ||
    (first === 198 && (second === 18 || second === 19)) ||
    (first === 198 && second === 51 && third === 100) ||
    (first === 203 && second === 0 && third === 113) ||
    first >= 224
  );
}

function isPublicIPAddress(address: string) {
  const version = isIP(address);
  if (version === 4) return !isPrivateIPv4(address);
  if (version !== 6) return false;

  const normalized = address.toLowerCase().split("%")[0];
  if (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb") ||
    normalized.startsWith("ff") ||
    normalized.startsWith("::ffff:") ||
    normalized.startsWith("2001:db8:")
  ) {
    return false;
  }
  return /^[23]/.test(normalized);
}

async function assertPublicHttpUrl(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only public HTTP or HTTPS websites can be enriched.");
  }
  if (
    url.username ||
    url.password ||
    (url.port && url.port !== "80" && url.port !== "443")
  ) {
    throw new Error("This website address cannot be fetched safely.");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".test") ||
    hostname.endsWith(".invalid")
  ) {
    throw new Error("This website address cannot be fetched safely.");
  }

  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicIPAddress(address))) {
    throw new Error("This website address resolves to a private or reserved network.");
  }
}

function parseRobotsRules(text: string): RobotsRule[] {
  const lines = text.split(/\r?\n/).map((line) => line.split("#", 1)[0].trim());
  const groups: { agents: string[]; rules: RobotsRule[] }[] = [];
  let current: { agents: string[]; rules: RobotsRule[] } | null = null;
  let hasRules = false;

  for (const line of lines) {
    if (!line) {
      if (current?.agents.length) hasRules = current.rules.length > 0;
      continue;
    }
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (field === "user-agent") {
      if (!current || hasRules) {
        current = { agents: [], rules: [] };
        groups.push(current);
        hasRules = false;
      }
      current.agents.push(value.toLowerCase());
    } else if ((field === "allow" || field === "disallow") && current && value) {
      current.rules.push({ allow: field === "allow", pattern: value });
      hasRules = true;
    }
  }

  return groups
    .filter((group) =>
      group.agents.some((agent) => agent === "*" || agent.includes("fieldnote")),
    )
    .flatMap((group) => group.rules);
}

function robotsRuleMatches(pattern: string, path: string) {
  if (pattern === "") return true;
  const hasEnd = pattern.endsWith("$");
  const rawPattern = hasEnd ? pattern.slice(0, -1) : pattern;
  const source = rawPattern
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  try {
    return new RegExp(`^${source}${hasEnd ? "$" : ""}`).test(path);
  } catch {
    return false;
  }
}

function robotsAllows(rules: RobotsRule[], url: URL) {
  const path = `${url.pathname}${url.search}`;
  const matching = rules
    .filter((rule) => robotsRuleMatches(rule.pattern, path))
    .sort(
      (left, right) =>
        right.pattern.replace(/[*$]/g, "").length -
        left.pattern.replace(/[*$]/g, "").length,
    );
  if (!matching.length) return true;
  const longest = matching[0].pattern.replace(/[*$]/g, "").length;
  const topRules = matching.filter(
    (rule) => rule.pattern.replace(/[*$]/g, "").length === longest,
  );
  return topRules.some((rule) => rule.allow);
}

async function readLimitedBody(response: Response, maxBytes: number) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      throw new Error(
        "The business website returned a page that is too large to inspect.",
      );
    }
    chunks.push(value);
  }
  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(body);
}

async function fetchLimited(
  input: URL,
  deadline: number,
  maxBytes: number,
  onRedirect: (url: URL) => Promise<boolean>,
): Promise<SafePage> {
  let url = new URL(input);
  for (let redirectCount = 0; redirectCount <= 4; redirectCount += 1) {
    await assertPublicHttpUrl(url);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error("The website took too long to respond.");
    const response = await fetch(url, {
      headers: {
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.7,*/*;q=0.1",
        "User-Agent": `FieldnoteLeadResearch/0.1 (${getAppEnv().APP_BASE_URL ?? "http://localhost:3000"})`,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(Math.min(remaining, SITE_BUDGET_MS)),
      cache: "no-store",
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location || redirectCount === 4) {
        throw new Error("The website redirected too many times.");
      }
      const target = new URL(location, url);
      if (!(await onRedirect(target))) {
        return {
          url: url.toString(),
          status: 403,
          contentType: "",
          body: "",
          fetchedAt: Date.now(),
        };
      }
      url = target;
      continue;
    }

    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    if (!response.ok) {
      return {
        url: url.toString(),
        status: response.status,
        contentType,
        body: "",
        fetchedAt: Date.now(),
      };
    }
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > maxBytes) {
      await response.body?.cancel();
      throw new Error(
        "The business website returned a page that is too large to inspect.",
      );
    }
    const body = await readLimitedBody(response, maxBytes);
    return {
      url: url.toString(),
      status: response.status,
      contentType,
      body,
      fetchedAt: Date.now(),
    };
  }
  throw new Error("The website redirected too many times.");
}

/** example.com and www.example.com are one site; many sites forward one to the other. */
function isSameSite(left: URL, right: URL) {
  const bare = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, "");
  return bare(left) === bare(right);
}

async function loadRobots(originUrl: URL, deadline: number): Promise<RobotsResult> {
  const cache = (globalThis.__fieldnoteRobotsCache ??= new Map());
  const robotsUrl = new URL("/robots.txt", originUrl.origin);
  const cached = cache.get(robotsUrl.origin);
  if (cached && Date.now() - cached.loadedAt < 30 * 60 * 1000) {
    return { rules: cached.rules, allowed: true, origin: cached.origin };
  }
  const refused = { rules: [], allowed: false, origin: robotsUrl.origin };

  try {
    const page = await fetchLimited(
      robotsUrl,
      deadline,
      MAX_ROBOTS_BYTES,
      async (target) => {
        if (!isSameSite(target, robotsUrl)) return false;
        return target.protocol === "https:" || robotsUrl.protocol === "http:";
      },
    );
    if (![200, 404, 410].includes(page.status)) return refused;
    const rules =
      page.status === 404 || page.status === 410 ? [] : parseRobotsRules(page.body);
    const { origin } = new URL(page.url);
    const entry = { rules, origin, loadedAt: Date.now() };
    cache.set(robotsUrl.origin, entry);
    cache.set(origin, entry);
    return { rules, allowed: true, origin };
  } catch {
    // If robots.txt cannot be read, fail closed instead of crawling without permission.
    return refused;
  }
}

function decodeNumericEntity(value: string, radix: number) {
  const codePoint = parseInt(value, radix);
  return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
    ? String.fromCodePoint(codePoint)
    : " ";
}

function decodeEntities(text: string) {
  return text
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => decodeNumericEntity(hex, 16))
    .replace(/&#(\d+);?/g, (_, decimal: string) => decodeNumericEntity(decimal, 10))
    .replace(/&(nbsp|amp|quot|apos|lt|gt);/gi, (entity) => {
      const values: Record<string, string> = {
        "&nbsp;": " ",
        "&amp;": "&",
        "&quot;": '"',
        "&apos;": "'",
        "&lt;": "<",
        "&gt;": ">",
      };
      return values[entity.toLowerCase()] ?? entity;
    });
}

export function htmlToVisibleText(html: string) {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<(br|hr)\b[^>]*>/gi, "\n")
      .replace(/<\/(p|div|section|article|li|h[1-6]|tr|footer|header)\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t\f\v]+/g, " ")
      .replace(/\n\s+/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  );
}

export async function fetchPublicWebsite(input: string): Promise<EnrichedSitePages> {
  let homepage: URL;
  try {
    homepage = new URL(input);
  } catch {
    throw new Error("Add a valid public website before enriching this lead.");
  }
  await assertPublicHttpUrl(homepage);

  const startedAt = Date.now();
  const deadline = startedAt + SITE_BUDGET_MS;
  const homepageRobots = await loadRobots(homepage, deadline);
  if (!homepageRobots.allowed) {
    throw new Error(
      "The website’s robots.txt does not allow a safe inspection right now.",
    );
  }

  const pageUrls = [
    new URL("/", homepageRobots.origin),
    ...COMMON_PATHS.map((path) => new URL(path, homepageRobots.origin)),
  ];
  const robotsByOrigin = new Map<string, RobotsRule[]>([
    [homepageRobots.origin, homepageRobots.rules],
  ]);
  const fetched = await Promise.all(
    pageUrls.map(async (pageUrl) => {
      const initialRules = await loadRobots(pageUrl, deadline);
      if (!initialRules.allowed || !robotsAllows(initialRules.rules, pageUrl))
        return null;
      try {
        return await fetchLimited(pageUrl, deadline, MAX_HTML_BYTES, async (target) => {
          if (!isSameSite(target, pageUrl)) return false;
          let targetRules = robotsByOrigin.get(target.origin);
          if (!targetRules) {
            const result = await loadRobots(target, deadline);
            if (!result.allowed) return false;
            targetRules = result.rules;
            robotsByOrigin.set(target.origin, targetRules);
          }
          return robotsAllows(targetRules, target);
        });
      } catch {
        return null;
      }
    }),
  );

  const pages = fetched.filter((page): page is SafePage =>
    Boolean(
      page?.status === 200 && /text\/html|application\/xhtml\+xml/.test(page.contentType),
    ),
  );
  const homePage = pages.find((page) => new URL(page.url).pathname === "/");
  return {
    pages,
    hasViewport: Boolean(
      homePage?.body && /<meta\b[^>]*name\s*=\s*["']?viewport/i.test(homePage.body),
    ),
    elapsedMs: Date.now() - startedAt,
  };
}
