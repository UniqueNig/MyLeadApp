import { NextRequest, NextResponse } from "next/server";

import { applyUnsubscribeToken } from "@/lib/compliance/unsubscribe";
import { connectToDatabase } from "@/lib/db";
import { checkEndpointRateLimit } from "@/lib/security/rate-limit";
import { readLimitedBody } from "@/lib/security/read-limited-body";


type RouteContext = { params: Promise<{ token: string }> };

function responsePage(message: string, status = 200) {
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Email preferences</title><style>body{margin:0;background:#f5f7f5;color:#1d2b26;font:16px/1.6 system-ui,sans-serif;display:grid;min-height:100vh;place-items:center}main{max-width:440px;margin:24px;padding:32px;border:1px solid #e6ebe7;border-radius:12px;background:#fff}h1{font-size:24px;line-height:1.2}p{color:#68766f}</style></head><body><main><p>FIELDNOTE EMAIL PREFERENCES</p><h1>${message}</h1><p>You can close this page.</p></main></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const rateLimit = await checkEndpointRateLimit(request, {
      scope: "unsubscribe",
      limit: 20,
      windowMs: 60_000,
    });
    if (!rateLimit.allowed) {
      const response = responsePage(
        "Too many requests. Please wait a moment and retry.",
        429,
      );
      response.headers.set("Retry-After", String(rateLimit.retryAfterSeconds));
      return response;
    }
  } catch {
    return responsePage("We couldn’t finish that yet. Please retry shortly.", 503);
  }

  const { token } = await context.params;
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/x-www-form-urlencoded")
  ) {
    return responsePage("The unsubscribe request is incomplete.", 400);
  }

  const body = await readLimitedBody(request, 4096);
  if (!body.ok) {
    return responsePage(
      body.reason === "too_large"
        ? "The unsubscribe request is too large."
        : "The unsubscribe request is incomplete.",
      body.reason === "too_large" ? 413 : 400,
    );
  }
  if (new URLSearchParams(body.text).get("List-Unsubscribe") !== "One-Click") {
    return responsePage("The unsubscribe request is incomplete.", 400);
  }

  try {
    await connectToDatabase();
    const result = await applyUnsubscribeToken(token);
    if (result === "invalid")
      return responsePage("This unsubscribe link is no longer available.", 404);
    return responsePage("You’re unsubscribed.");
  } catch {
    return responsePage("We couldn’t finish that yet. Please retry shortly.", 503);
  }
}
