import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { Suppression } from "@/models/Suppression";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Suppression entry not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Confirm the removal before continuing." },
      { status: 400 },
    );
  }
  if (
    typeof body !== "object" ||
    body === null ||
    !("confirm" in body) ||
    body.confirm !== true
  ) {
    return NextResponse.json(
      { error: "Confirm the removal before continuing." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const removed = await Suppression.findByIdAndDelete(id);
    if (!removed) {
      return NextResponse.json(
        { error: "Suppression entry not found." },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "The suppression entry could not be removed." },
      { status: 503 },
    );
  }
}
