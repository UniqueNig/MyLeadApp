// Live setup checklist, computed from the workspace's real state instead of a
// hard-coded list. Used by the overview page and the top-bar badge.

import { connectToDatabase } from "@/lib/db";
import { getAppEnv } from "@/lib/env";
import { DailyAutomationState } from "@/models/DailyAutomationState";
import { Niche } from "@/models/Niche";
import { SearchProfile } from "@/models/SearchProfile";
import { SendingState } from "@/models/SendingState";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export type SetupStep = {
  key: string;
  title: string;
  done: boolean;
  /** What to do next (when not done) or what is in place (when done). */
  detail: string;
  href?: string;
  action?: string;
};

// Daily preparation runs on weekdays; allow a weekend gap before flagging it.
const DAILY_RUN_FRESH_MS = 4 * 24 * 60 * 60 * 1000;

export async function getSetupStatus(now = new Date()) {
  await connectToDatabase();
  const env = getAppEnv();
  const [settings, activeProfile, activeNiches, nichesWithoutPitch, automation, sending] =
    await Promise.all([
      WorkspaceSettings.findOne({ key: "owner" }).lean(),
      SearchProfile.exists({
        active: true,
        "nicheIds.0": { $exists: true },
        "cities.0": { $exists: true },
      }),
      Niche.countDocuments({ active: true }),
      Niche.countDocuments({ active: true, "pitchAngles.0": { $exists: false } }),
      DailyAutomationState.findOne({ key: "daily" }).lean(),
      SendingState.findOne({ key: "owner" }).lean(),
    ]);

  const senderMissing = [
    !settings?.senderName && "name",
    !settings?.senderRole && "role",
    !settings?.portfolioUrl && "portfolio link",
    !settings?.offerDescription && "offer description",
    !settings?.postalAddress && "postal address",
  ].filter(Boolean) as string[];

  const replyTo = settings?.replyToEmail || env.REPLY_TO_EMAIL;
  const sendingMissing = [
    !env.RESEND_API_KEY && "RESEND_API_KEY",
    !env.RESEND_FROM_EMAIL && "RESEND_FROM_EMAIL",
    !env.RESEND_WEBHOOK_SECRET && "RESEND_WEBHOOK_SECRET",
    !replyTo && "reply-to inbox",
  ].filter(Boolean) as string[];

  const dailyFresh =
    Boolean(automation?.lastRunAt) &&
    now.getTime() - automation!.lastRunAt!.getTime() < DAILY_RUN_FRESH_MS &&
    automation?.lastOutcome !== "failed";

  const steps: SetupStep[] = [
    {
      key: "sender",
      title: "Sender profile",
      done: senderMissing.length === 0,
      detail: senderMissing.length
        ? `Add your ${senderMissing.join(", ")} so drafts can introduce you.`
        : "Your name, offer, portfolio, and address are used in every draft.",
      href: "/settings",
      action: "Open Settings",
    },
    {
      key: "profile",
      title: "Target search profile",
      done: Boolean(activeProfile),
      detail: activeProfile
        ? "Daily preparation rotates through your active niches and cities."
        : "Save an active profile with at least one niche and city.",
      href: "/search",
      action: "Find leads",
    },
    {
      key: "pitch",
      title: "Pitch angles for each niche",
      done: activeNiches > 0 && nichesWithoutPitch === 0,
      detail:
        activeNiches === 0
          ? "Activate at least one niche."
          : nichesWithoutPitch
            ? `${nichesWithoutPitch} active niche${nichesWithoutPitch === 1 ? " has" : "s have"} no pitch angle, so drafts can’t suggest an idea.`
            : "Every active niche has an idea for drafts and WhatsApp messages.",
      href: "/search",
      action: "Edit niches",
    },
    {
      key: "sending",
      title: "Email sending",
      done: sendingMissing.length === 0,
      detail: sendingMissing.length
        ? `Set ${sendingMissing.join(", ")} on Render to send approved emails.`
        : "Resend, delivery updates, and your reply-to inbox are connected.",
    },
    {
      key: "daily",
      title: "Daily preparation running",
      done: dailyFresh,
      detail: dailyFresh
        ? "Leads are being prepared on schedule."
        : automation?.lastOutcome === "failed"
          ? "The last daily run failed. Check the Daily automation panel below."
          : "No recent daily run. The built-in scheduler starts it on weekday mornings once the server has been up; check that APP_BASE_URL is set on Render.",
    },
    {
      key: "first-send",
      title: "First approved email sent",
      done: Boolean(sending?.firstSentAt),
      detail: sending?.firstSentAt
        ? "Your sender is warming up with a low daily limit."
        : "Approve a draft, then use Send next approved email now on the Sent page.",
      href: sending?.firstSentAt ? undefined : "/queue",
      action: "Open the queue",
    },
  ];

  const done = steps.filter((step) => step.done).length;
  return { steps, done, total: steps.length, complete: done === steps.length };
}

export type SetupStatus = Awaited<ReturnType<typeof getSetupStatus>>;
