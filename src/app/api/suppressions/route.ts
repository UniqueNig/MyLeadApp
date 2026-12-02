import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { PAGE_SIZES, pageWindow, parsePage } from "@/lib/pagination";
import {
  addSuppression,
  applySuppressionToMatchingLeads,
  normalizeSuppressionValue,
} from "@/lib/compliance/suppression";
import {
  Suppression,
  SUPPRESSION_REASONS,
  SUPPRESSION_TYPES,
} from "@/models/Suppression";

const suppressionInputSchema = z
  .object({
    type: z.enum(SUPPRESSION_TYPES),
    value: z.string().trim().min(1).max(254),
    reason: z.enum(SUPPRESSION_REASONS).default("manual"),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.type === "email" && !z.string().email().safeParse(input.value).success) {
      context.addIssue({ code: "custom", message: "Enter a valid email address." });
    }
    if (input.type === "domain") {
      const domain = normalizeSuppressionValue("domain", input.value);
      if (
        !domain ||
        domain.length > 253 ||
        !domain.includes(".") ||
        !domain
          .split(".")
          .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
      ) {
        context.addIssue({ code: "custom", message: "Enter a valid public domain." });
      }
    }
  });

export async function GET(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  try {
    await connectToDatabase();
    const total = await Suppression.estimatedDocumentCount();
    const pager = pageWindow(
      total,
      parsePage(request.nextUrl.searchParams.get("page")),
      PAGE_SIZES.api,
    );
    const suppressions = await Suppression.find()
      .sort({ addedAt: -1, _id: -1 })
      .skip(pager.skip)
      .limit(pager.pageSize)
      .lean();
    return NextResponse.json({
      suppressions,
      page: pager.page,
      totalPages: pager.totalPages,
      total,
    });
  } catch {
    return NextResponse.json(
      { error: "The suppression list is temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid suppression details." },
      { status: 400 },
    );
  }
  const parsed = suppressionInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the suppression details." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const suppression = await addSuppression(parsed.data);
    await applySuppressionToMatchingLeads(parsed.data);
    return NextResponse.json({ suppression }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "The suppression could not be saved. Try again shortly." },
      { status: 503 },
    );
  }
}
