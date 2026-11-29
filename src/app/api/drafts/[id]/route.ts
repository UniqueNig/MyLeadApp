import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { editDraftSchema, savePendingDraft } from "@/lib/drafts/queue-actions";
import { serializeEmailDraft } from "@/lib/drafts/serialize";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter a valid subject and email body." },
      { status: 400 },
    );
  }
  const parsed = editDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the email copy." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const { id } = await context.params;
    const draft = await savePendingDraft(id, parsed.data);
    if (!draft) {
      return NextResponse.json(
        { error: "This draft is no longer waiting for approval." },
        { status: 409 },
      );
    }
    return NextResponse.json({ draft: serializeEmailDraft(draft) });
  } catch {
    return NextResponse.json({ error: "The draft could not be saved." }, { status: 503 });
  }
}
