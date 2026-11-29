import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { connectToDatabase } from "@/lib/db";
import { getAppEnv } from "@/lib/env";
import {
  clearLoginFailures,
  getLoginLockout,
  recordFailedLogin,
  secondsUntilUnlock,
} from "@/lib/auth/login-throttle";
import { readLimitedBody } from "@/lib/security/read-limited-body";
import {
  issueSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth/session";

const loginSchema = z.object({
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest) {
  const body = await readLimitedBody(request, 4096);
  if (!body.ok) {
    return NextResponse.json(
      {
        error:
          body.reason === "too_large"
            ? "The sign-in request is too large."
            : "Enter your password to continue.",
      },
      { status: body.reason === "too_large" ? 413 : 400 },
    );
  }

  let parsedBody: z.infer<typeof loginSchema>;
  try {
    parsedBody = loginSchema.parse(JSON.parse(body.text));
  } catch {
    return NextResponse.json(
      { error: "Enter your password to continue." },
      { status: 400 },
    );
  }

  try {
    const env = getAppEnv();
    if (!env.MONGODB_URI || !env.AUTH_PASSWORD_HASH || !env.SESSION_SECRET) {
      return NextResponse.json(
        { error: "Owner login is not configured yet. Check the setup guide." },
        { status: 503 },
      );
    }

    await connectToDatabase();

    const existingLockout = await getLoginLockout();
    if (existingLockout) {
      const seconds = secondsUntilUnlock(existingLockout);
      return NextResponse.json(
        { error: `Too many attempts. Try again in ${Math.ceil(seconds / 60)} minutes.` },
        { status: 429, headers: { "Retry-After": String(seconds) } },
      );
    }

    const passwordMatches = await bcrypt.compare(
      parsedBody.password,
      env.AUTH_PASSWORD_HASH,
    );
    if (!passwordMatches) {
      await recordFailedLogin();
      const lockedUntil = await getLoginLockout();
      if (lockedUntil) {
        const seconds = secondsUntilUnlock(lockedUntil);
        return NextResponse.json(
          {
            error: `Too many attempts. Try again in ${Math.ceil(seconds / 60)} minutes.`,
          },
          { status: 429, headers: { "Retry-After": String(seconds) } },
        );
      }

      return NextResponse.json(
        { error: "That password did not match. Try again." },
        { status: 401 },
      );
    }

    await clearLoginFailures();
    const token = await issueSessionToken();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
    return response;
  } catch {
    return NextResponse.json(
      { error: "Sign in is temporarily unavailable. Try again shortly." },
      { status: 503 },
    );
  }
}
