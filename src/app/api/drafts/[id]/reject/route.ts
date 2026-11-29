import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { rejectDraftSchema, rejectPendingDraft } from "@/lib/drafts/queue-actions";
import { serializeEmailDraft } from "@/lib/drafts/serialize";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Add a reason for rejecting this draft." },
      { status: 400 },
    );
  }
  const parsed = rejectDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Add a reason for rejecting this draft.",
      },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const { id } = await context.params;
    const draft = await rejectPendingDraft(id, parsed.data.reason);
    if (!draft) {
      return NextResponse.json(
        { error: "This draft is no longer waiting for approval." },
        { status: 409 },
      );
    }
    return NextResponse.json({ draft: serializeEmailDraft(draft) });
  } catch {
    return NextResponse.json(
      { error: "The draft could not be rejected." },
      { status: 503 },
    );
  }
}
