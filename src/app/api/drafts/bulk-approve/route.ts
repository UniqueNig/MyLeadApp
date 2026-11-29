import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { approvePendingDraft, bulkApproveSchema } from "@/lib/drafts/queue-actions";

export async function POST(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Select drafts to approve." }, { status: 400 });
  }
  const parsed = bulkApproveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Select up to 25 drafts." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const results: { id: string; error: string }[] = [];
    const approvedIds: string[] = [];
    for (const id of [...new Set(parsed.data.ids)]) {
      const result = await approvePendingDraft(id);
      if (result.ok) approvedIds.push(id);
      else results.push({ id, error: result.error });
    }
    return NextResponse.json({ approvedIds, failures: results });
  } catch {
    return NextResponse.json(
      { error: "The selected drafts could not be approved." },
      { status: 503 },
    );
  }
}
