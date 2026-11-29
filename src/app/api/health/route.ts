import { NextResponse } from "next/server";

import { connectToDatabase } from "@/lib/db";
import { getAppEnv } from "@/lib/env";

export async function GET() {
  try {
    const { MONGODB_URI } = getAppEnv();
    if (!MONGODB_URI) {
      return NextResponse.json(
        { status: "degraded", checks: { database: "not_configured" } },
        { status: 503 },
      );
    }

    await connectToDatabase();
    return NextResponse.json({
      status: "ok",
      checks: { database: "connected" },
    });
  } catch {
    return NextResponse.json(
      { status: "degraded", checks: { database: "unavailable" } },
      { status: 503 },
    );
  }
}
