// In-process scheduler. GitHub's free scheduled workflows were delayed or
// skipped, so the running server drives the work itself. UptimeRobot's health
// pings keep the free Render instance awake; if it restarts, the scheduler
// restarts with it. All existing safeguards still apply: the daily run holds a
// once-per-day lease, the send processor holds its own lock and checks the send
// window, spacing, daily cap, outreach rule, and suppression list.

import { runDailyAutomation, runRefillAutomation } from "@/lib/automation/daily";
import { getAppEnv } from "@/lib/env";
import { runSendingAutomation } from "@/lib/sending/processor";

const TICK_MS = 5 * 60 * 1000;
const FIRST_TICK_MS = 60 * 1000;
const DAILY_TIME_ZONE = "Africa/Lagos";
/** Daily preparation starts from this local hour on weekdays. */
const DAILY_START_HOUR = 7;
/** Extra lead-finding rounds stop at this local hour. */
const REFILL_END_HOUR = 19;

declare global {
  var __fieldnoteSchedulerStarted: boolean | undefined;
}

let sendRunning = false;
let dailyRunning = false;

function lagosNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DAILY_TIME_ZONE,
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { weekday: value("weekday"), hour: Number(value("hour")) };
}

async function runSendTick(baseUrl: string) {
  if (sendRunning) return;
  sendRunning = true;
  try {
    const result = await runSendingAutomation(baseUrl);
    if (result.status !== "idle") {
      console.info("[scheduler] send:", JSON.stringify(result));
    }
  } catch (error) {
    console.error(
      "[scheduler] send failed:",
      error instanceof Error ? error.message.slice(0, 200) : "unknown",
    );
  } finally {
    sendRunning = false;
  }
}

async function runDailyTick(baseUrl: string) {
  if (dailyRunning) return;
  const { weekday, hour } = lagosNow();
  if (weekday === "Sat" || weekday === "Sun" || hour < DAILY_START_HOUR) return;
  dailyRunning = true;
  try {
    // Returns quickly with "already_ran" after the first run of the day.
    const result = await runDailyAutomation(baseUrl);
    if (result.status !== "already_ran") {
      console.info("[scheduler] daily:", result.status);
    } else if (hour < REFILL_END_HOUR) {
      // Extra lead-finding rounds every few hours through the working day.
      const refill = await runRefillAutomation(baseUrl);
      if (refill.status === "completed") {
        console.info(
          "[scheduler] refill: searched",
          refill.summary.searched,
          "drafted",
          refill.summary.draftsCreated,
        );
      }
    }
  } catch (error) {
    console.error(
      "[scheduler] daily failed:",
      error instanceof Error ? error.message.slice(0, 200) : "unknown",
    );
  } finally {
    dailyRunning = false;
  }
}

function tick() {
  let baseUrl: string | undefined;
  try {
    baseUrl = getAppEnv().APP_BASE_URL;
  } catch {
    return;
  }
  if (!baseUrl) return;
  // Independent so a long daily run never delays sending.
  void runSendTick(baseUrl);
  void runDailyTick(baseUrl);
}

export function startInternalScheduler() {
  if (globalThis.__fieldnoteSchedulerStarted) return;
  globalThis.__fieldnoteSchedulerStarted = true;
  setTimeout(tick, FIRST_TICK_MS);
  setInterval(tick, TICK_MS);
  console.info(
    "[scheduler] started: sending every 5 minutes; lead finding on weekdays from 7am, every 3 hours until 7pm",
  );
}
