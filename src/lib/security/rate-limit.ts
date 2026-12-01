import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { NextRequest } from "next/server";

import { connectToDatabase } from "@/lib/db";
import { getAppEnv } from "@/lib/env";
import { EndpointRateLimit } from "@/models/EndpointRateLimit";

type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

function clientAddress(request: NextRequest) {
  // Reverse proxies append the connecting address to X-Forwarded-For. Using
  // the rightmost value avoids trusting an address supplied by the client.
  const forwarded = request.headers.get("x-forwarded-for");
  const forwardedAddress = forwarded?.split(",").at(-1)?.trim();
  if (forwardedAddress && isIP(forwardedAddress)) return forwardedAddress;

  const realAddress = request.headers.get("x-real-ip")?.trim();
  return realAddress && isIP(realAddress) ? realAddress : "unknown";
}

export async function checkEndpointRateLimit(
  request: NextRequest,
  input: { scope: string; limit: number; windowMs: number },
): Promise<RateLimitResult> {
  const { SESSION_SECRET } = getAppEnv();
  if (!SESSION_SECRET) throw new Error("Rate limiting is not configured.");

  const now = Date.now();
  const windowStart = Math.floor(now / input.windowMs);
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil(((windowStart + 1) * input.windowMs - now) / 1000),
  );
  const addressDigest = createHmac("sha256", SESSION_SECRET)
    .update(clientAddress(request))
    .digest("hex");
  const id = `${input.scope}:${addressDigest}:${windowStart}`;
  const expiresAt = new Date((windowStart + 1) * input.windowMs + 60 * 60_000);

  await connectToDatabase();

  let bucket: { count: number } | null;
  try {
    bucket = await EndpointRateLimit.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: "after", projection: { count: 1 } },
    )
      .select({ count: 1 })
      .lean();
  } catch (error) {
    // Concurrent first requests can race to insert the same bucket. The
    // unique _id lets one win; apply the increment to its bucket here.
    if ((error as { code?: number })?.code !== 11000) throw error;
    await EndpointRateLimit.updateOne({ _id: id }, { $inc: { count: 1 } });
    bucket = await EndpointRateLimit.findById(id).select({ count: 1 }).lean();
  }

  if (!bucket) throw new Error("Could not record the rate limit bucket.");
  return { allowed: bucket.count <= input.limit, retryAfterSeconds };
}
