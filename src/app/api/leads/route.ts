import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { isDuplicateKeyError } from "@/lib/leads/errors";
import { escapeRegex, normalizeLeadInput } from "@/lib/leads/normalize";
import { serializeLead } from "@/lib/leads/serialize";
import { PAGE_SIZES, pageWindow, parsePage } from "@/lib/pagination";
import { leadInputSchema, leadListQuerySchema } from "@/lib/leads/validation";
import { Lead, type LeadDocument } from "@/models/Lead";

type LeadListFilter = {
  status?: LeadDocument["status"];
  $or?: Array<
    Partial<
      Record<
        "companyName" | "contactName" | "email" | "domain" | "niche" | "city" | "country",
        RegExp
      >
    >
  >;
};

export async function GET(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const params = request.nextUrl.searchParams;
  const parsedQuery = leadListQuerySchema.safeParse({
    q: params.get("q") ?? undefined,
    status: params.get("status") ?? undefined,
  });
  if (!parsedQuery.success) {
    return NextResponse.json({ error: "Invalid lead filters." }, { status: 400 });
  }

  const filter: LeadListFilter = {};
  if (parsedQuery.data.status) filter.status = parsedQuery.data.status;
  if (parsedQuery.data.q) {
    const search = new RegExp(escapeRegex(parsedQuery.data.q), "i");
    filter.$or = [
      { companyName: search },
      { contactName: search },
      { email: search },
      { domain: search },
      { niche: search },
      { city: search },
      { country: search },
    ];
  }

  try {
    await connectToDatabase();
    const total = await Lead.countDocuments(filter);
    const pager = pageWindow(total, parsePage(params.get("page")), PAGE_SIZES.api);
    const documents = await Lead.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(pager.skip)
      .limit(pager.pageSize);

    return NextResponse.json({
      leads: documents.map(serializeLead),
      total,
      page: pager.page,
      totalPages: pager.totalPages,
      limit: pager.pageSize,
    });
  } catch {
    return NextResponse.json(
      { error: "Leads are temporarily unavailable. Try again shortly." },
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
    return NextResponse.json({ error: "Enter valid lead details." }, { status: 400 });
  }

  const parsed = leadInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the lead details." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const normalized = normalizeLeadInput(parsed.data);
    if (normalized.domain && (await Lead.exists({ domain: normalized.domain }))) {
      return NextResponse.json(
        { error: "A lead with this website domain is already saved." },
        { status: 409 },
      );
    }

    const lead = await Lead.create({
      ...normalized,
      status: normalized.status ?? "new",
      emailFoundAt: normalized.emailSourceUrl ? new Date() : undefined,
    });
    return NextResponse.json({ lead: serializeLead(lead) }, { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { error: "A lead with this website or place ID is already saved." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "The lead could not be saved. Try again shortly." },
      { status: 503 },
    );
  }
}
