import { NextRequest, NextResponse } from "next/server";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { parseLeadCsv, type CsvRowIssue, type ParsedLeadCsv } from "@/lib/leads/csv";
import { isDuplicateKeyError } from "@/lib/leads/errors";
import { normalizeLeadInput } from "@/lib/leads/normalize";
import { csvImportSchema } from "@/lib/leads/validation";
import { Lead } from "@/models/Lead";

const MAX_REQUEST_BYTES = 1_100_000;

export async function POST(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { error: "CSV files must be 1 MB or smaller." },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: "CSV files must be 1 MB or smaller." },
        { status: 413 },
      );
    }
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Choose a valid CSV file." }, { status: 400 });
  }

  const parsedBody = csvImportSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? "Choose a valid CSV file." },
      { status: 400 },
    );
  }

  let parsedCsv: ParsedLeadCsv;
  try {
    parsedCsv = parseLeadCsv(parsedBody.data.csvText);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The CSV could not be read.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const preparedRows = parsedCsv.rows.map((row) => ({
      rowNumber: row.rowNumber,
      data: normalizeLeadInput(row.input),
    }));
    const domains = [
      ...new Set(
        preparedRows
          .map((row) => row.data.domain)
          .filter((domain): domain is string => Boolean(domain)),
      ),
    ];
    const existingDomains = new Set(
      domains.length ? await Lead.distinct("domain", { domain: { $in: domains } }) : [],
    );
    const seenDomains = new Set<string>();
    const issues: CsvRowIssue[] = [...parsedCsv.issues];
    let imported = 0;
    let duplicates = 0;

    for (const row of preparedRows) {
      if (
        row.data.domain &&
        (existingDomains.has(row.data.domain) || seenDomains.has(row.data.domain))
      ) {
        duplicates += 1;
        continue;
      }

      if (row.data.domain) seenDomains.add(row.data.domain);

      try {
        await Lead.create({
          ...row.data,
          status: row.data.status ?? "new",
        });
        imported += 1;
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          duplicates += 1;
        } else {
          issues.push({
            rowNumber: row.rowNumber,
            message: "This row could not be saved.",
          });
        }
      }
    }

    return NextResponse.json({
      imported,
      duplicates,
      invalidRows: issues.length,
      totalRows: parsedCsv.totalRows,
      errors: issues.slice(0, 50),
      errorsTruncated: issues.length > 50,
    });
  } catch {
    return NextResponse.json(
      { error: "CSV import is temporarily unavailable. Try again shortly." },
      { status: 503 },
    );
  }
}
