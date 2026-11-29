import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { BusinessExclusion } from "@/models/BusinessExclusion";

const exclusionSchema = z
  .object({
    type: z.enum(["name", "domain"]),
    value: z.string().trim().min(2).max(180),
  })
  .strict();

function normalizeExclusion(type: "name" | "domain", value: string) {
  const normalized = value.trim().toLocaleLowerCase("en");
  if (type === "domain") {
    const domain = normalized
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split(/[/:?#]/)[0];
    if (
      !/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)
    ) {
      return null;
    }
    return domain;
  }
  return normalized;
}

export async function GET(request: NextRequest) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  try {
    await connectToDatabase();
    const exclusions = await BusinessExclusion.find().sort({ type: 1, value: 1 }).lean();
    return NextResponse.json({
      exclusions: exclusions.map((exclusion) => ({
        _id: exclusion._id.toString(),
        type: exclusion.type,
        value: exclusion.value,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "The exclusion list is unavailable." },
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
      { error: "Enter valid exclusion details." },
      { status: 400 },
    );
  }

  const parsed = exclusionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check the exclusion details." },
      { status: 400 },
    );
  }
  const normalizedValue = normalizeExclusion(parsed.data.type, parsed.data.value);
  if (!normalizedValue) {
    return NextResponse.json(
      { error: "Enter a valid website domain, such as example.com." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const exclusion = await BusinessExclusion.create({
      type: parsed.data.type,
      value: parsed.data.value.trim(),
      normalizedValue,
    });
    return NextResponse.json(
      {
        exclusion: {
          _id: exclusion._id.toString(),
          type: exclusion.type,
          value: exclusion.value,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json(
        { error: "This exclusion is already saved." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "The exclusion could not be saved." },
      { status: 503 },
    );
  }
}
