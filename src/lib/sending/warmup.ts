// Earned warm-up. The 7-day schedule in lib/sending/time.ts is the slowest
// pace. When the current step has gone well, the sender moves up after
// WARMUP_FAST_STEP_DAYS instead: enough emails sent at this step, almost no
// bounces, and no spam complaints. Any trouble just leaves it on the slow
// schedule; the bounce and complaint pauses in lib/sending/state.ts still apply.

import { SentEmail } from "@/models/SentEmail";
import { SendingState } from "@/models/SendingState";
import {
  WARMUP_SLOW_STEP_DAYS,
  WARMUP_STEPS,
  currentWarmupLevel,
} from "@/lib/sending/time";

/** Days at a step before a healthy sender can move up. */
export const WARMUP_FAST_STEP_DAYS = 4;
/** Bounce rate at this step that must stay below this to move up early. */
const FAST_MAX_BOUNCE_RATE = 0.02;
/** Emails needed at a step, as a multiple of its daily limit (two full days). */
const FAST_SAMPLE_DAYS = 2;

const DAY_MS = 86_400_000;

type WarmupState = {
  firstSentAt?: Date;
  warmupLevel?: number;
  warmupLevelSince?: Date;
};

/** When the current step began. */
export function warmupStepStartedAt(now: Date, state: WarmupState) {
  if (!state.firstSentAt) return undefined;
  const level = currentWarmupLevel(now, state);
  if (state.warmupLevel === level && state.warmupLevelSince) return state.warmupLevelSince;
  return new Date(state.firstSentAt.getTime() + level * WARMUP_SLOW_STEP_DAYS * DAY_MS);
}

/**
 * Moves the sender up one warm-up step early when the current step went well.
 * Returns the state to use for today's limit.
 */
export async function advanceWarmup(state: WarmupState, now: Date): Promise<WarmupState> {
  if (!state.firstSentAt) return state;
  const level = currentWarmupLevel(now, state);
  if (level >= WARMUP_STEPS.length) return state;

  const since = warmupStepStartedAt(now, state);
  if (!since || now.getTime() - since.getTime() < WARMUP_FAST_STEP_DAYS * DAY_MS) {
    return state;
  }

  const sends = await SentEmail.find({
    sentAt: { $gte: since },
    status: { $in: ["sent", "delivered", "bounced", "complained"] },
  })
    .select("status")
    .lean();
  if (sends.length < WARMUP_STEPS[level] * FAST_SAMPLE_DAYS) return state;
  if (sends.some((item) => item.status === "complained")) return state;
  const bounced = sends.filter((item) => item.status === "bounced").length;
  if (bounced / sends.length >= FAST_MAX_BOUNCE_RATE) return state;

  const next = { warmupLevel: level + 1, warmupLevelSince: now };
  await SendingState.updateOne({ key: "owner" }, { $set: next });
  console.info("[warmup] moved up early to", next.warmupLevel, "after", sends.length, "sends");
  return { ...state, ...next };
}
