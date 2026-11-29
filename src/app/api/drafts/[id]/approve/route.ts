import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { approvePendingDraft } from "@/lib/drafts/queue-actions";
import { serializeEmailDraft } from "@/lib/drafts/serialize";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  try {
    await connectToDatabase();
    const { id } = await context.params;
    const result = await approvePendingDraft(id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
    return NextResponse.json({ draft: serializeEmailDraft(result.draft) });
  } catch {
    return NextResponse.json(
      { error: "The draft could not be approved." },
      { status: 503 },
    );
  }
}
