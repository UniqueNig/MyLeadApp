import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { runDailyAutomation } from "@/lib/automation/daily";
import { getAppEnv } from "@/lib/env";


function hasCronAuthorization(request: NextRequest, secret: string) {
  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const received = Buffer.from(match[1]);
  const expected = Buffer.from(secret);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function POST(request: NextRequest) {
  try {
    const env = getAppEnv();
    if (!env.CRON_SECRET) {
      return NextResponse.json(
        { error: "Daily automation is not configured." },
        { status: 503 },
      );
    }
    if (!hasCronAuthorization(request, env.CRON_SECRET)) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const result = await runDailyAutomation(env.APP_BASE_URL || request.nextUrl.origin);
    if (result.status === "already_running") {
      return NextResponse.json({ status: result.status }, { status: 202 });
    }
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Daily lead preparation could not complete. It can be retried safely." },
      { status: 503 },
    );
  }
}
