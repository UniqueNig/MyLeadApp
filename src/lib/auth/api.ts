import { NextResponse, type NextRequest } from "next/server";

import { requestHasSession } from "@/lib/auth/session";

export async function requireApiSession(request: NextRequest) {
  if (!(await requestHasSession(request))) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (origin) {
      try {
        if (new URL(origin).origin !== request.nextUrl.origin) {
          return NextResponse.json(
            { error: "Request origin is not allowed." },
            { status: 403 },
          );
        }
      } catch {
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
