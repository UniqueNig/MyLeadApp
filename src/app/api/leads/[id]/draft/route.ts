import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { createInitialDraftForLead, DraftRuleError } from "@/lib/drafts/create";
import { DraftGenerationError } from "@/lib/drafts/generate";
import { serializeEmailDraft } from "@/lib/drafts/serialize";
import { getAppEnv } from "@/lib/env";

type RouteContext = { params: Promise<{ id: string }> };


export async function POST(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  try {
    await connectToDatabase();
    const env = getAppEnv();
    const result = await createInitialDraftForLead(
      id,
      env.APP_BASE_URL || request.nextUrl.origin,
    );
    return NextResponse.json(
      {
        draft: serializeEmailDraft(result.draft),
        alreadyExists: result.alreadyExists,
      },
      { status: result.alreadyExists ? 200 : 201 },
    );
  } catch (error) {
    if (error instanceof DraftRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof DraftGenerationError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    console.error("Draft creation failed", {
      leadId: id,
      message: error instanceof Error ? error.message.slice(0, 300) : "unknown",
    });
    return NextResponse.json(
      { error: "The draft could not be created. Try again shortly." },
      { status: 503 },
    );
  }
}
