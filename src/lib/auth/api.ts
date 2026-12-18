import { NextResponse, type NextRequest } from "next/server";

import { requestHasSession } from "@/lib/auth/session";

function expectedRequestOrigin(request: NextRequest) {
  const configuredBaseUrl = process.env.APP_BASE_URL?.trim();
  if (configuredBaseUrl) {
    try {
      return new URL(configuredBaseUrl).origin;
    } catch {
      // Fall back to the request URL when a public base URL is not configured correctly.
    }
  }
  return request.nextUrl.origin;
}

/**
 * The origin the browser used to reach this server. The app can be served on
 * more than one address (for example myleadapp.onrender.com and a custom
 * domain), so a request is same-origin when it matches the host it was sent to.
 */
function servedOrigin(request: NextRequest) {
  const host = (
    request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? ""
  )
    .split(",")[0]
    .trim();
  if (!host) return undefined;
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ||
    request.nextUrl.protocol.replace(":", "");
  try {
    return new URL(`${proto}://${host}`).origin;
  } catch {
    return undefined;
  }
}

function hasSameOrigin(request: NextRequest, origin: string) {
  try {
    const actual = new URL(origin).origin;
    return actual === expectedRequestOrigin(request) || actual === servedOrigin(request);
  } catch {
    return false;
  }
}

export async function requireApiSession(request: NextRequest) {
  if (!(await requestHasSession(request))) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (origin) {
      if (!hasSameOrigin(request, origin)) {
        return NextResponse.json(
          { error: "Request origin is not allowed." },
          { status: 403 },
        );
      }
    } else if (request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json(
        { error: "Request origin is not allowed." },
        { status: 403 },
      );
    }
  }

  return null;
}
