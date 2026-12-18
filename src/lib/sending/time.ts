type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

function localParts(date: Date, timeZone: string): LocalParts & { weekday: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    weekday: values.weekday ?? "",
  };
}

function localTimeToUtc(parts: LocalParts, timeZone: string) {
  const targetAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
  );
  let candidate = targetAsUtc;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const observed = localParts(new Date(candidate), timeZone);
    const observedAsUtc = Date.UTC(
      observed.year,
      observed.month - 1,
      observed.day,
      observed.hour,
      observed.minute,
    );
    candidate += targetAsUtc - observedAsUtc;
  }
  return new Date(candidate);
}

export function localDayRange(date: Date, timeZone: string) {
  const parts = localParts(date, timeZone);
  const start = localTimeToUtc({ ...parts, hour: 0, minute: 0 }, timeZone);
  const nextDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  const nextParts = {
    year: nextDay.getUTCFullYear(),
    month: nextDay.getUTCMonth() + 1,
    day: nextDay.getUTCDate(),
  };
  const end = localTimeToUtc({ ...nextParts, hour: 0, minute: 0 }, timeZone);
  return { start, end };
}

function minutesFromClock(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function isWithinSendWindow(
  date: Date,
  input: { timeZone: string; start: string; end: string },
) {
  const parts = localParts(date, input.timeZone);
  const minuteOfDay = parts.hour * 60 + parts.minute;
  const isWeekday = !["Sat", "Sun"].includes(parts.weekday);
  return (
    isWeekday &&
    minuteOfDay >= minutesFromClock(input.start) &&
    minuteOfDay < minutesFromClock(input.end)
  );
}

/** Daily limits while a new sender warms up; after the last step, the Settings cap applies. */
export const WARMUP_STEPS = [10, 20, 35, 50] as const;
/** The slowest pace: one step every this many days, whatever the results. */
export const WARMUP_SLOW_STEP_DAYS = 7;
const DAY_MS = 86_400_000;

/** The step the plain 7-day schedule has reached. */
export function scheduledWarmupLevel(now: Date, firstSentAt: Date) {
  const days = Math.floor((now.getTime() - firstSentAt.getTime()) / DAY_MS);
  return Math.min(WARMUP_STEPS.length, Math.max(0, Math.floor(days / WARMUP_SLOW_STEP_DAYS)));
}

/**
 * The current warm-up step: the later of the 7-day schedule and any step earned
 * early by healthy sending (see lib/sending/warmup.ts).
 */
export function currentWarmupLevel(
  now: Date,
  state: { firstSentAt?: Date; warmupLevel?: number } | null | undefined,
) {
  if (!state?.firstSentAt) return 0;
  return Math.min(
    WARMUP_STEPS.length,
    Math.max(state.warmupLevel ?? 0, scheduledWarmupLevel(now, state.firstSentAt)),
  );
}

export function dailyWarmupLimit(
  now: Date,
  state: { firstSentAt?: Date; warmupLevel?: number } | null | undefined,
  configuredCap: number,
) {
  const level = currentWarmupLevel(now, state);
  const rampLimit = level < WARMUP_STEPS.length ? WARMUP_STEPS[level] : configuredCap;
  return Math.min(configuredCap, rampLimit);
}

export function addBusinessDays(date: Date, businessDays: number, timeZone: string) {
  const original = localParts(date, timeZone);
  const cursor = new Date(Date.UTC(original.year, original.month - 1, original.day));
  let added = 0;
  while (added < businessDays) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) added += 1;
  }
  return localTimeToUtc(
    {
      year: cursor.getUTCFullYear(),
      month: cursor.getUTCMonth() + 1,
      day: cursor.getUTCDate(),
      hour: original.hour,
      minute: original.minute,
    },
    timeZone,
  );
}

/**
 * The first moment (to the next 5 minutes) when the send window opens in a
 * time zone, looking up to 8 days ahead. Undefined if it never opens.
 */
export function nextWindowStart(
  from: Date,
  input: { timeZone: string; start: string; end: string },
) {
  const stepMs = 5 * 60 * 1000;
  const first = Math.ceil(from.getTime() / stepMs) * stepMs;
  for (let at = first; at < from.getTime() + 8 * 24 * 60 * 60 * 1000; at += stepMs) {
    if (isWithinSendWindow(new Date(at), input)) return new Date(at);
  }
  return undefined;
}
