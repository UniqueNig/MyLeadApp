// Runs once when the Next.js server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production") return;
  // Set INTERNAL_SCHEDULER=off on the host to rely on external schedulers only.
  if (process.env.INTERNAL_SCHEDULER === "off") return;

  const { startInternalScheduler } = await import("@/lib/automation/scheduler");
  startInternalScheduler();
}
