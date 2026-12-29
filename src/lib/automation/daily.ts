import { randomUUID } from "node:crypto";

import { connectToDatabase } from "@/lib/db";
import type { NoDraftReason, NoDraftReasonCounts } from "@/lib/automation/outcomes";
import { isOutreachAllowed, type OutreachBasis } from "@/lib/compliance/permission";
import { createInitialDraftForLead, DraftRuleError } from "@/lib/drafts/create";
import { applyIntentToRecentReplies } from "@/lib/replies/opt-out";
import { recheckPendingDrafts, recheckWhatsappLeads } from "@/lib/drafts/recheck";
import type { DraftRuleCode } from "@/lib/drafts/create";
import { DraftGenerationError } from "@/lib/drafts/generate";
import { queueDueFollowUps } from "@/lib/followups/daily";
import { sendDailySummaryEmail } from "@/lib/automation/summary-email";
import {
  discoverAndImportBusinesses,
  findBacklogForTarget,
} from "@/lib/discovery/run-search";
import { ensureNichePresets } from "@/lib/discovery/niches";
import { worldTurn } from "@/lib/discovery/world-places";
import { enrichLeadDocument } from "@/lib/enrichment/run";
import {
  countReviewableDrafts,
  emailableFilter,
  whatsappFilter,
} from "@/lib/leads/channel";
import { removeUnreachableLeads } from "@/lib/leads/cleanup";
import { verifyLeadDocument } from "@/lib/email/verify-lead";
import { DailyAutomationState } from "@/models/DailyAutomationState";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { Niche } from "@/models/Niche";
import type { NicheDocument } from "@/models/Niche";
import { SearchProfile } from "@/models/SearchProfile";
import { SentEmail } from "@/models/SentEmail";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";
import { localDayRange } from "@/lib/sending/time";
import type { SummaryEmailStatus } from "@/models/DailyAutomationState";

const OWNER_TIME_ZONE = "Africa/Lagos";
const QUEUE_TARGET = 25;
const TARGETS_PER_RUN = 4;
const MAX_SEARCH_RESULTS = 20;
const LEADS_PER_TARGET = 10;
/** Small, so every new lead from a worldwide search is researched in the same run. */
const WORLD_LEADS_PER_TARGET = 7;
const MAX_LEADS_TO_PROCESS = 40;
const MAX_CATCH_UP = 10;
const LEASE_DURATION_MS = 30 * 60 * 1000;

type DailySummary = {
  profileName?: string;
  targets?: string[];
  searched: number;
  imported: number;
  enriched: number;
  verified: number;
  draftsCreated: number;
  followUpsCreated: number;
  approvedWaiting: number;
  whatsappReady: number;
  replies: number;
  bounces: number;
  summaryEmailStatus: SummaryEmailStatus;
  summaryEmailError?: string;
  failedLeads: number;
  removedLeads: number;
  noDraftReasons: NoDraftReasonCounts;
  pendingBefore: number;
  pendingAfter: number;
  skippedReason?: string;
};

type LeadOutcome = { kind: "drafted" } | { kind: "skipped"; reason: NoDraftReason };

const DRAFT_RULE_REASONS: Record<DraftRuleCode, NoDraftReason | undefined> = {
  not_found: undefined,
  already_active: "notEligible",
  no_email: "noEmailOnWebsite",
  email_not_valid: "emailCheckFailed",
  no_email_source: "missingEmailSource",
  suppressed: "suppressed",
  not_eligible_status: "notEligible",
  setup_needed: "setupNeeded",
  below_score: "belowScore",
  no_research: "noResearchEvidence",
  same_inbox: "notEligible",
  other: "notEligible",
};

function localDayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: OWNER_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function acquireDailyLease(day: string) {
  const current = await DailyAutomationState.findOne({ key: "daily" }).lean();
  if (current?.lastRunDay === day) return { status: "already_ran" as const };

  const lockId = randomUUID();
  const now = new Date();
  try {
    const state = await DailyAutomationState.findOneAndUpdate(
      {
        key: "daily",
        $and: [
          { $or: [{ lockUntil: { $exists: false } }, { lockUntil: { $lte: now } }] },
          { $or: [{ lastRunDay: { $exists: false } }, { lastRunDay: { $ne: day } }] },
        ],
      },
      {
        $set: { lockId, lockUntil: new Date(now.getTime() + LEASE_DURATION_MS) },
        $setOnInsert: { key: "daily" },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
    return state?.lockId === lockId
      ? { status: "acquired" as const, lockId }
      : { status: "already_running" as const };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      Number((error as { code?: unknown }).code) === 11000
    ) {
      const latest = await DailyAutomationState.findOne({ key: "daily" }).lean();
      return latest?.lastRunDay === day
        ? { status: "already_ran" as const }
        : { status: "already_running" as const };
    }
    throw error;
  }
}

async function finishDailyLease(
  lockId: string,
  day: string,
  input:
    | { outcome: "completed" | "skipped"; summary: DailySummary }
    | { outcome: "failed"; error: string },
) {
  const update =
    input.outcome === "failed"
      ? {
          $set: {
            lastRunAt: new Date(),
            lastOutcome: input.outcome,
            lastError: input.error,
          },
          $unset: { lockId: 1, lockUntil: 1 },
        }
      : {
          $set: {
            lastRunAt: new Date(),
            lastRunDay: day,
            lastOutcome: input.outcome,
            lastSummary: input.summary,
          },
          $unset: { lockId: 1, lockUntil: 1, lastError: 1 },
        };
  await DailyAutomationState.updateOne({ key: "daily", lockId }, update);
}

type SearchTarget = {
  key: string;
  source: string;
  niche: NicheDocument;
  city: string;
  country: string;
  maxResults: number;
  point?: { latitude: number; longitude: number };
};

/** The next city and niche of the worldwide rotation, moving it on by one turn. */
async function nextWorldTarget(): Promise<SearchTarget | null> {
  const niches = await Niche.find({ active: true }).sort({ name: 1, _id: 1 });
  if (!niches.length) return null;
  const before = await DailyAutomationState.findOneAndUpdate(
    { key: "daily" },
    { $inc: { worldTurn: 1 }, $setOnInsert: { key: "daily" } },
    { upsert: true, returnDocument: "before" },
  ).lean();
  const { place, nicheIndex } = worldTurn(before?.worldTurn ?? 0, niches.length);
  const niche = niches[nicheIndex];
  return {
    key: `world:${niche._id}:${place.city}:${place.country}`,
    source: "Worldwide",
    niche,
    city: place.city,
    country: place.country,
    maxResults: WORLD_LEADS_PER_TARGET,
    point: { latitude: place.latitude, longitude: place.longitude },
  };
}

/** The next city and niche from the owner's saved searches, oldest first. */
async function nextProfileTarget(): Promise<SearchTarget | null> {
  const target = await pickNextTarget();
  if (!target) return null;
  // Advance the rotation first so a failed search doesn't block the next target.
  const { profile, niche, city } = target;
  profile.lastRunAt = new Date();
  profile.nextNicheIndex = (target.selectedNicheIndex + 1) % profile.nicheIds.length;
  profile.nextCityIndex = (target.cityIndex + 1) % profile.cities.length;
  await profile.save();
  return {
    key: `${profile._id}:${niche._id}:${city}`,
    source: profile.name,
    niche,
    city,
    country: profile.country,
    maxResults: MAX_SEARCH_RESULTS,
  };
}

async function pickNextTarget() {
  const profiles = await SearchProfile.find({ active: true }).sort({
    lastRunAt: 1,
    _id: 1,
  });
  for (const profile of profiles) {
    if (!profile.nicheIds.length || !profile.cities.length) continue;
    const startingIndex = profile.nextNicheIndex % profile.nicheIds.length;
    let niche: NicheDocument | null = null;
    let selectedNicheIndex = startingIndex;
    for (let offset = 0; offset < profile.nicheIds.length; offset += 1) {
      const index = (startingIndex + offset) % profile.nicheIds.length;
      niche = await Niche.findOne({ _id: profile.nicheIds[index], active: true });
      if (niche) {
        selectedNicheIndex = index;
        break;
      }
    }
    if (!niche) continue;

    const cityIndex = profile.nextCityIndex % profile.cities.length;
    const city = profile.cities[cityIndex];
    if (!city) continue;
    return { profile, niche, city, selectedNicheIndex, cityIndex };
  }
  return null;
}

async function processLead(
  leadId: string,
  baseUrl: string,
  basis: OutreachBasis | undefined,
): Promise<{ enriched: number; verified: number; outcome: LeadOutcome } | null> {
  const lead = await Lead.findById(leadId);
  if (!lead) return null;
  let enriched = 0;
  let verified = 0;
  const skip = (reason: NoDraftReason) => ({
    enriched,
    verified,
    outcome: { kind: "skipped", reason } as const,
  });

  const needsResearch =
    !lead.enrichedAt || Date.now() - lead.enrichedAt.getTime() > 30 * 24 * 60 * 60 * 1000;
  if (needsResearch) {
    try {
      await enrichLeadDocument(lead);
      enriched = 1;
    } catch (error) {
      // A blocked or offline website is an expected public-data gap, not a crash.
      if (lead.website) return skip("researchFailed");
      throw error;
    }
  }

  if (!lead.email) {
    return skip(lead.website ? "noEmailOnWebsite" : "noWebsiteNoEmail");
  }
  if (!lead.emailSourceUrl || !lead.emailFoundAt) return skip("missingEmailSource");

  if (lead.emailStatus !== "valid") {
    const check = await verifyLeadDocument(lead);
    verified = 1;
    if (check.suppressed) return skip("suppressed");
    if (check.emailStatus !== "valid") return skip("emailCheckFailed");
  }
  // A draft that can't be approved only fills the queue. These leads show up on
  // WhatsApp instead, and are drafted once permission is recorded.
  if (!isOutreachAllowed(lead, basis)) return skip("needsPermission");

  try {
    const result = await createInitialDraftForLead(lead._id.toString(), baseUrl);
    return result.alreadyExists
      ? skip("alreadyInQueue")
      : { enriched, verified, outcome: { kind: "drafted" } };
  } catch (error) {
    const reason =
      error instanceof DraftRuleError
        ? DRAFT_RULE_REASONS[error.code]
        : error instanceof DraftGenerationError
          ? "draftTooLong"
          : undefined;
    if (reason) return skip(reason);
    throw error;
  }
}

async function executeDailyRun(
  baseUrl: string,
  options: { cleanup: boolean } = { cleanup: true },
): Promise<DailySummary> {
  // Tidy the lead list first: drop discovered leads nobody can contact.
  let removedLeads = 0;
  if (options.cleanup) {
    try {
      removedLeads = await removeUnreachableLeads();
    } catch {
      // Cleanup is housekeeping; never block preparation on it.
    }
    try {
      // Honour removal requests in replies that arrived before this check existed.
      await applyIntentToRecentReplies();
    } catch {
      // Same: never block preparation on housekeeping.
    }
    try {
      // Withdraw waiting drafts whose finding turns out not to be true.
      await recheckPendingDrafts();
    } catch {
      // Same: never block preparation on housekeeping.
    }
    try {
      const outreach = await WorkspaceSettings.findOne({ key: "owner" })
        .select("outreachBasis")
        .lean();
      await recheckWhatsappLeads(await whatsappFilter(outreach?.outreachBasis));
    } catch {
      // Same: never block preparation on housekeeping.
    }
  }
  const settings = await WorkspaceSettings.findOne({ key: "owner" })
    .select("outreachBasis scoreThreshold searchWorldwide")
    .lean();
  const basis = settings?.outreachBasis;
  const pendingBefore = await countReviewableDrafts(basis);
  const summary: DailySummary = {
    searched: 0,
    imported: 0,
    enriched: 0,
    verified: 0,
    draftsCreated: 0,
    followUpsCreated: 0,
    approvedWaiting: 0,
    whatsappReady: 0,
    replies: 0,
    bounces: 0,
    summaryEmailStatus: "not_configured",
    failedLeads: 0,
    removedLeads,
    noDraftReasons: {},
    pendingBefore,
    pendingAfter: pendingBefore,
  };
  summary.followUpsCreated = await queueDueFollowUps(
    baseUrl,
    Math.max(0, QUEUE_TARGET - pendingBefore),
  );
  summary.pendingAfter = await countReviewableDrafts(basis);
  if (summary.pendingAfter >= QUEUE_TARGET) {
    summary.skippedReason =
      "Your review queue is full, so no new search ran. Approve or reject some drafts to continue.";
    return finalizeSummary(summary, basis);
  }

  // Several niche/city targets per run. With worldwide search on, the saved
  // searches get the first turn and the rest go around the world.
  const worldwide = settings?.searchWorldwide ?? true;
  if (worldwide) await ensureNichePresets();
  const candidateIds: string[] = [];
  // Leads researched earlier that can be emailed now, for example because
  // permission was just recorded or the outreach rule changed.
  const catchUp = await Lead.find({
    ...emailableFilter(basis),
    emailStatus: "valid",
    status: { $in: ["new", "qualified"] },
    enrichedAt: { $exists: true },
    score: { $gte: settings?.scoreThreshold ?? 40 },
  })
    .sort({ score: -1, createdAt: 1 })
    .limit(MAX_CATCH_UP)
    .select("_id")
    .lean();
  candidateIds.push(...catchUp.map((lead) => lead._id.toString()));
  const profileNames = new Set<string>();
  const visited = new Set<string>();
  const searchProblems: string[] = [];
  const targets: string[] = [];
  for (let round = 0; round < TARGETS_PER_RUN; round += 1) {
    const target =
      worldwide && round > 0
        ? await nextWorldTarget()
        : ((await nextProfileTarget()) ?? (worldwide ? await nextWorldTarget() : null));
    if (!target || visited.has(target.key)) break;
    visited.add(target.key);
    profileNames.add(target.source);
    targets.push(`${target.niche.name} in ${target.city}, ${target.country}`);

    let found: { _id: { toString(): string } }[] = [];
    try {
      if (round > 0) await new Promise((resolve) => setTimeout(resolve, 5_000));
      const discovery = await discoverAndImportBusinesses({
        niche: target.niche,
        city: target.city,
        country: target.country,
        maxResults: target.maxResults,
        point: target.point,
        prospectsOnly: true,
      });
      summary.searched += discovery.searched;
      summary.imported += discovery.imported;
      found = [...discovery.leads, ...discovery.updatedLeads];
    } catch {
      searchProblems.push(`${target.niche.name} in ${target.city}`);
    }
    const backlog = await findBacklogForTarget({
      niche: target.niche.name,
      city: target.city,
      country: target.country,
      limit: LEADS_PER_TARGET,
    });
    for (const lead of [...found, ...backlog].slice(0, LEADS_PER_TARGET)) {
      const id = lead._id.toString();
      if (!candidateIds.includes(id)) candidateIds.push(id);
    }
  }
  if (targets.length) summary.targets = targets;
  if (!visited.size) {
    summary.skippedReason = worldwide
      ? "Every niche is hidden, so there was nothing to search for."
      : "Worldwide search is off and no active saved search was found.";
    // Leads found earlier can still be drafted without a new search.
    if (!candidateIds.length) return finalizeSummary(summary, basis);
  }
  summary.profileName = [...profileNames].join(", ").slice(0, 80) || undefined;
  if (searchProblems.length) {
    summary.skippedReason =
      `The public map service didn’t answer for ${searchProblems.join("; ")}. Those will be retried on a later run.`.slice(
        0,
        240,
      );
  }

  for (const leadId of candidateIds.slice(0, MAX_LEADS_TO_PROCESS)) {
    const currentPending = await countReviewableDrafts(basis);
    if (currentPending >= QUEUE_TARGET) break;
    try {
      const result = await processLead(leadId, baseUrl, basis);
      if (!result) continue;
      summary.enriched += result.enriched;
      summary.verified += result.verified;
      if (result.outcome.kind === "drafted") {
        summary.draftsCreated += 1;
      } else {
        const { reason } = result.outcome;
        summary.noDraftReasons[reason] = (summary.noDraftReasons[reason] ?? 0) + 1;
      }
    } catch {
      summary.failedLeads += 1;
    }
  }

  return finalizeSummary(summary, basis);
}

async function finalizeSummary(summary: DailySummary, basis: OutreachBasis | undefined) {
  const now = new Date();
  const day = localDayRange(now, OWNER_TIME_ZONE);
  const [pending, approved, whatsappReady, replies, bounces] = await Promise.all([
    countReviewableDrafts(basis),
    EmailDraft.countDocuments({ status: { $in: ["approved", "scheduled"] } }),
    Lead.countDocuments({
      ...(await whatsappFilter(basis)),
      $or: [
        { whatsappOutreach: { $exists: false } },
        { "whatsappOutreach.stage": "opened" as const },
      ],
    }),
    SentEmail.countDocuments({ repliedAt: { $gte: day.start, $lt: day.end } }),
    SentEmail.countDocuments({ bouncedAt: { $gte: day.start, $lt: day.end } }),
  ]);
  summary.pendingAfter = pending;
  summary.approvedWaiting = approved;
  summary.whatsappReady = whatsappReady;
  summary.replies = replies;
  summary.bounces = bounces;
  return summary;
}

export async function runDailyAutomation(baseUrl: string) {
  await connectToDatabase();
  const day = localDayKey();
  const lease = await acquireDailyLease(day);
  if (lease.status !== "acquired") {
    if (lease.status === "already_ran") {
      const state = await DailyAutomationState.findOne({
        key: "daily",
        lastRunDay: day,
      });
      if (state?.lastSummary && state.lastSummary.summaryEmailStatus !== "sent") {
        const email = await sendDailySummaryEmail(day, state.lastSummary);
        state.lastSummary.summaryEmailStatus = email.status;
        state.lastSummary.summaryEmailError =
          email.status === "failed" ? email.error : undefined;
        await state.save();
      }
    }
    return { status: lease.status } as const;
  }

  try {
    const summary = await executeDailyRun(baseUrl);
    const email = await sendDailySummaryEmail(day, summary);
    summary.summaryEmailStatus = email.status;
    if (email.status === "failed") summary.summaryEmailError = email.error;
    const didWork = summary.searched + summary.enriched + summary.draftsCreated > 0;
    const outcome = summary.skippedReason && !didWork ? "skipped" : "completed";
    await finishDailyLease(lease.lockId, day, { outcome, summary });
    return { status: outcome, summary } as const;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message.slice(0, 480)
        : "Daily lead preparation failed.";
    await finishDailyLease(lease.lockId, day, { outcome: "failed", error: message });
    throw error;
  }
}

/** Hours between extra lead-finding rounds after the morning run. */
export const REFILL_INTERVAL_HOURS = 3;

/**
 * An extra lead-finding round later in the day. Same steps as the morning run
 * (search, research, check emails, draft) without cleanup or the summary
 * email. It only runs after today's morning run, at most every few hours, and
 * stops by itself while the review queue is full.
 */
export async function runRefillAutomation(baseUrl: string) {
  await connectToDatabase();
  const day = localDayKey();
  const morning = await DailyAutomationState.findOne({ key: "daily" }).lean();
  if (morning?.lastRunDay !== day) return { status: "waiting_for_morning_run" } as const;

  const now = new Date();
  const lockId = randomUUID();
  const dueBefore = new Date(now.getTime() - REFILL_INTERVAL_HOURS * 60 * 60 * 1000);
  const earliest = morning.lastRunAt && morning.lastRunAt > dueBefore;
  if (earliest) return { status: "not_due" } as const;

  let claimed;
  try {
    claimed = await DailyAutomationState.findOneAndUpdate(
      {
        key: "refill",
        $and: [
          { $or: [{ lockUntil: { $exists: false } }, { lockUntil: { $lte: now } }] },
          {
            $or: [{ lastRunAt: { $exists: false } }, { lastRunAt: { $lte: dueBefore } }],
          },
        ],
      },
      {
        $set: { lockId, lockUntil: new Date(now.getTime() + LEASE_DURATION_MS) },
        $setOnInsert: { key: "refill" },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (Number((error as { code?: unknown })?.code) === 11000) {
      return { status: "not_due" } as const;
    }
    throw error;
  }
  if (claimed?.lockId !== lockId) return { status: "not_due" } as const;

  try {
    const summary = await executeDailyRun(baseUrl, { cleanup: false });
    summary.summaryEmailStatus = "not_configured";
    await DailyAutomationState.updateOne(
      { key: "refill", lockId },
      {
        $set: {
          lastRunAt: new Date(),
          lastRunDay: day,
          lastOutcome: "completed",
          lastSummary: summary,
        },
        $unset: { lockId: 1, lockUntil: 1, lastError: 1 },
      },
    );
    return { status: "completed", summary } as const;
  } catch (error) {
    await DailyAutomationState.updateOne(
      { key: "refill", lockId },
      {
        $set: {
          lastRunAt: new Date(),
          lastOutcome: "failed",
          lastError:
            error instanceof Error ? error.message.slice(0, 480) : "Lead refill failed.",
        },
        $unset: { lockId: 1, lockUntil: 1 },
      },
    );
    throw error;
  }
}
