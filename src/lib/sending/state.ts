import { SendingState } from "@/models/SendingState";

export async function getOrCreateSendingState() {
  try {
    await SendingState.updateOne(
      { key: "owner" },
      { $setOnInsert: { key: "owner" } },
      { upsert: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if ((error as { code?: number })?.code !== 11000) throw error;
  }
  return SendingState.findOne({ key: "owner" });
}

export async function pauseSending(
  reason: "manual" | "complaint" | "bounce_rate" | "configuration",
  message?: string,
) {
  await getOrCreateSendingState();
  await SendingState.updateOne(
    { key: "owner" },
    {
      $set: {
        paused: true,
        pauseReason: reason,
        pausedAt: new Date(),
        ...(message ? { lastError: message.slice(0, 500) } : {}),
      },
    },
  );
}

/** Below this many recent sends, the percentage rule is too noisy to use. */
const MIN_BOUNCE_SAMPLE = 25;
/** Bounces that pause sending while the sample is still small. */
const MAX_EARLY_BOUNCES = 3;

export async function checkSendingHealth() {
  const state = await SendingState.findOne({ key: "owner" })
    .select("complaintReviewedAt bounceRateReviewedAt")
    .lean();
  const { SentEmail } = await import("@/models/SentEmail");
  const complaint = await SentEmail.exists({
    status: "complained",
    ...(state?.complaintReviewedAt
      ? { complainedAt: { $gt: state.complaintReviewedAt } }
      : {}),
  });
  if (complaint) return { safe: false as const, reason: "complaint" as const };

  const recent = await SentEmail.find({
    sentAt: {
      $exists: true,
      ...(state?.bounceRateReviewedAt ? { $gt: state.bounceRateReviewedAt } : {}),
    },
    status: { $in: ["sent", "delivered", "bounced", "complained"] },
  })
    .sort({ sentAt: -1 })
    .limit(100)
    .select("status")
    .lean();
  const bounced = recent.filter((item) => item.status === "bounced").length;
  const bounceRate = recent.length ? bounced / recent.length : 0;
  // With only a few sends, one bounce is already "over 4%". Until there's a
  // meaningful sample, pause only on repeated bounces.
  const tooManyBounces =
    recent.length < MIN_BOUNCE_SAMPLE ? bounced >= MAX_EARLY_BOUNCES : bounceRate > 0.04;
  if (tooManyBounces) {
    return {
      safe: false as const,
      reason: "bounce_rate" as const,
      bounceRate,
      sampleSize: recent.length,
    };
  }
  return { safe: true as const, bounceRate, sampleSize: recent.length };
}
