import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { getAppEnv } from "@/lib/env";
import { runSendingAutomation } from "@/lib/sending/processor";

/**
 * Owner-triggered send attempt. Runs the same processor as the scheduler, so
 * the send window, spacing, daily cap, permission, and suppression rules all
 * still apply; at most one approved email is sent per click.
 */
export async function POST(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  try {
    const env = getAppEnv();
    const result = await runSendingAutomation(env.APP_BASE_URL || request.nextUrl.origin);
    return NextResponse.json({ result });
  } catch {
    return NextResponse.json(
      { error: "The send attempt could not run. Nothing was sent; try again shortly." },
      { status: 503 },
    );
  }
}
