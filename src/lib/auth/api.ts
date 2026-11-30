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

function hasSameOrigin(request: NextRequest, origin: string) {
  try {
    return new URL(origin).origin === expectedRequestOrigin(request);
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
