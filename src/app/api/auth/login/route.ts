import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { connectToDatabase } from "@/lib/db";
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
import { OwnerCredential } from "@/models/OwnerCredential";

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
    if (!process.env.MONGODB_URI?.trim()) {
      return NextResponse.json(
        { error: "The owner database connection is not configured yet." },
        { status: 503 },
      );
    }
    if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
      return NextResponse.json(
        { error: "The owner session is not configured yet. Check the setup guide." },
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

    const ownerCredential = await OwnerCredential.findOne({ key: "owner" }).select(
      "+passwordHash",
    );
    if (!ownerCredential?.passwordHash) {
      return NextResponse.json(
        {
          error:
            "Owner password setup is incomplete. Run the local password setup command.",
        },
        { status: 503 },
      );
    }

    const passwordMatches = await bcrypt.compare(
      parsedBody.password,
      ownerCredential.passwordHash,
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
  } catch (error) {
    console.error(
      `Owner sign-in failed (${error instanceof Error ? error.name : "unknown error"}).`,
    );
    return NextResponse.json(
      { error: "Sign in is temporarily unavailable. Try again shortly." },
      { status: 503 },
    );
  }
}
