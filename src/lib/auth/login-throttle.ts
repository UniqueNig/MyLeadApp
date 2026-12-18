import mongoose from "mongoose";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;
const THROTTLE_ID = "owner-login";

const LoginThrottleSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    failures: { type: [Date], default: [] },
    lockedUntil: { type: Date, default: null },
  },
  { versionKey: false },
);

const LoginThrottle =
  mongoose.models.LoginThrottle ?? mongoose.model("LoginThrottle", LoginThrottleSchema);

export async function getLoginLockout() {
  const state = await LoginThrottle.findById(THROTTLE_ID)
    .select({ lockedUntil: 1 })
    .lean();
  const lockedUntil = state?.lockedUntil;

  return lockedUntil && lockedUntil.getTime() > Date.now() ? lockedUntil : null;
}

export async function recordFailedLogin() {
  const now = new Date();
  const cutoff = new Date(now.getTime() - WINDOW_MS);
  const lockedUntil = new Date(now.getTime() + LOCKOUT_MS);

  // The pipeline keeps the 15-minute window and increments it atomically so
  // parallel login requests cannot reset or bypass the lockout counter.
  await LoginThrottle.updateOne(
    { _id: THROTTLE_ID },
    [
      {
        $set: {
          failures: {
            $filter: {
              input: { $ifNull: ["$failures", []] },
              as: "failure",
              cond: { $gt: ["$$failure", cutoff] },
            },
          },
        },
      },
      {
        $set: {
          failures: { $concatArrays: ["$failures", [now]] },
          lockedUntil: {
            $cond: [
              {
                $gte: [{ $add: [{ $size: "$failures" }, 1] }, MAX_FAILURES],
              },
              lockedUntil,
              null,
            ],
          },
        },
      },
    ],
    // Mongoose 9 rejects update pipelines unless they are allowed explicitly.
    { upsert: true, updatePipeline: true },
  );
}

export async function clearLoginFailures() {
  await LoginThrottle.updateOne(
    { _id: THROTTLE_ID },
    { $set: { failures: [], lockedUntil: null } },
  );
}

export function secondsUntilUnlock(lockedUntil: Date) {
  return Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 1000));
}
