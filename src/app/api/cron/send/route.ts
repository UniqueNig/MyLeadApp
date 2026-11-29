import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { getAppEnv } from "@/lib/env";
import { runSendingAutomation } from "@/lib/sending/processor";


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
        { error: "Sending automation is not configured." },
        { status: 503 },
      );
    }
    if (!hasCronAuthorization(request, env.CRON_SECRET)) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const result = await runSendingAutomation(env.APP_BASE_URL || request.nextUrl.origin);
    if (
      ["already_running", "paused", "idle", "configuration_missing"].includes(
        result.status,
      )
    ) {
      return NextResponse.json(result, { status: 202 });
    }
    if (result.status === "failed") return NextResponse.json(result, { status: 200 });
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        error:
          "The approved send could not be processed. The same message can be retried safely.",
      },
      { status: 503 },
    );
  }
}
