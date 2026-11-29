import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { BusinessExclusion } from "@/models/BusinessExclusion";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Exclusion not found." }, { status: 404 });
  }

  try {
    await connectToDatabase();
    const deleted = await BusinessExclusion.findByIdAndDelete(id);
    if (!deleted)
      return NextResponse.json({ error: "Exclusion not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "The exclusion could not be removed." },
      { status: 503 },
    );
  }
}
