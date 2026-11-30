import Link from "next/link";
import { connection } from "next/server";

import { connectToDatabase } from "@/lib/db";
import { getDashboardAnalytics } from "@/lib/analytics/dashboard";
import type { ReplyBreakdown } from "@/lib/analytics/dashboard";
import { dailyWarmupLimit, localDayRange } from "@/lib/sending/time";
import { LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import { DailyAutomationState } from "@/models/DailyAutomationState";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { SendingState } from "@/models/SendingState";
import { SentEmail } from "@/models/SentEmail";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

const setupSteps = [
  {
    number: "01",
    title: "Secure foundation is ready",
    description: "Owner login, signed session, and database connection are in place.",
    state: "complete",
  },
  {
    number: "02",
    title: "Lead management is ready",
    description: "Add businesses by hand or bring in your existing CSV.",
    state: "complete",
  },
  {
    number: "03",
    title: "Set your target profile",
    description:
      "Choose niches and cities once; the daily job rotates through them automatically.",
    state: "upcoming",
  },
];

function AnalyticsBreakdown({ rows }: { rows: ReplyBreakdown[] }) {
  if (!rows.length) {
    return (
      <p className="analytics-empty-note">
        Reply insights appear after leads are contacted.
      </p>
    );
  }
  return (
    <div className="analytics-breakdown-list">
      {rows.map((row) => (
        <div className="analytics-breakdown-row" key={row.label}>
          <strong>{row.label}</strong>
          <span>
            {row.replies} / {row.sent} replied
          </span>
          <b>{(row.replyRate * 100).toFixed(1)}%</b>
        </div>
      ))}
    </div>
  );
}

export default async function OverviewPage() {
  await connection();
  await connectToDatabase();
  const pendingCount = await EmailDraft.countDocuments({ status: "pending" });
  const [approvedCount, repliesWaiting, state, settings] = await Promise.all([
    EmailDraft.countDocuments({ status: { $in: ["approved", "scheduled"] } }),
    Lead.countDocuments({ status: { $in: ["replied", "interested", "meeting_booked"] } }),
    SendingState.findOne({ key: "owner" }).lean(),
    WorkspaceSettings.findOne({ key: "owner" }).lean(),
  ]);
  const now = new Date();
  const [analytics, automation] = await Promise.all([
    getDashboardAnalytics(now),
    DailyAutomationState.findOne({ key: "daily" }).lean(),
  ]);
  const timeZone = settings?.timeZone || "Africa/Lagos";
  const day = localDayRange(now, timeZone);
  const sentToday = await SentEmail.countDocuments({
    sentAt: { $gte: day.start, $lt: day.end },
  });
  const dailyCap = dailyWarmupLimit(now, state?.firstSentAt, settings?.dailyCap ?? 20);
  const sendCapPercent = dailyCap
    ? Math.min(100, Math.round((sentToday / dailyCap) * 100))
    : 0;
  const metrics = [
    {
      label: "Ready for review",
      value: String(pendingCount),
      note: pendingCount ? "Open your approval queue" : "Drafts will appear here",
      href: "/queue",
    },
    {
      label: "Replies to follow up",
      value: String(repliesWaiting),
      note: "Replied, interested, or meeting booked",
    },
    {
      label: "Sent today",
      value: `${sentToday} / ${dailyCap}`,
      note: state?.paused
        ? "Sending is paused"
        : "Approved only · spaced 3–12 minutes apart",
    },
    {
      label: "Approved and waiting",
      value: String(approvedCount),
      note: state?.paused ? "Sending is paused" : "Waiting for the next scheduled send",
    },
  ];
  const funnelStatuses = [
    "new",
    "qualified",
    "drafted",
    "approved",
    "sent",
    "replied",
    "interested",
    "won",
  ] as const;
  const maxFunnelCount = Math.max(
    1,
    ...funnelStatuses.map((status) => analytics.statusCounts[status]),
  );
  const healthLevel = state?.paused
    ? "paused"
    : !analytics.health30Days.total
      ? "waiting"
      : analytics.health7Days.complaints > 0 || analytics.health7Days.bounceRate > 0.02
        ? "watch"
        : "healthy";
  const healthLabel =
    healthLevel === "paused"
      ? "Sending paused"
      : healthLevel === "waiting"
        ? "No send history"
        : healthLevel === "watch"
          ? "Watch deliverability"
          : "Deliverability healthy";
  const rateLabel = (rate: number) => (rate * 100).toFixed(1) + "%";
  const automationDate = automation?.lastRunAt
    ? new Intl.DateTimeFormat("en-NG", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Lagos",
      }).format(automation.lastRunAt)
    : "";

  return (
    <div className="overview-page">
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">YOUR OUTREACH, AT A GLANCE</p>
          <h1>
            Welcome to your workspace<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">
            Review initial emails and follow-ups here. Daily preparation uses your active
            search profiles.
          </p>
        </div>
        <div className="page-heading-art" aria-hidden="true">
          <span className="orbit orbit-one" />
          <span className="orbit orbit-two" />
          <span className="orbit-center">✳</span>
        </div>
      </div>

      <section className="metric-grid" aria-label="Outreach overview">
        {metrics.map((metric, index) => (
          <article className={`metric-card metric-card-${index + 1}`} key={metric.label}>
            <div className="metric-topline">
              <span>{metric.label}</span>
              {metric.label === "Sent today" ? (
                <span
                  className="metric-spark metric-cap-ring"
                  role="img"
                  aria-label={sentToday + " of " + dailyCap + " messages sent today"}
                  style={{
                    background:
                      "conic-gradient(var(--accent) " +
                      sendCapPercent +
                      "%, var(--surface-muted) 0)",
                  }}
                >
                  <i>{sendCapPercent}%</i>
                </span>
              ) : (
                <span className="metric-spark" aria-hidden="true">
                  {index === 0 ? "↗" : index === 1 ? "↩" : "✓"}
                </span>
              )}
            </div>
            <strong>{metric.value}</strong>
            {"href" in metric && typeof metric.href === "string" ? (
              <Link className="metric-link" href={metric.href}>
                {metric.note} →
              </Link>
            ) : (
              <p>{metric.note}</p>
            )}
          </article>
        ))}
      </section>

      <section
        className="analytics-dashboard"
        aria-label="Pipeline and outreach analytics"
      >
        <article className="analytics-panel funnel-panel">
          <div className="analytics-panel-heading">
            <div>
              <p className="eyebrow">LEAD FUNNEL</p>
              <h2>Pipeline by status</h2>
            </div>
            <span>
              {Object.values(analytics.statusCounts).reduce(
                (sum, count) => sum + count,
                0,
              )}{" "}
              leads
            </span>
          </div>
          <div className="funnel-list">
            {funnelStatuses.map((status) => {
              const count = analytics.statusCounts[status];
              return (
                <div className="funnel-row" key={status}>
                  <span>{LEAD_STATUS_LABELS[status]}</span>
                  <div
                    className="funnel-track"
                    role="progressbar"
                    aria-label={LEAD_STATUS_LABELS[status] + " leads"}
                    aria-valuemin={0}
                    aria-valuemax={maxFunnelCount}
                    aria-valuenow={count}
                  >
                    <span style={{ width: (count / maxFunnelCount) * 100 + "%" }} />
                  </div>
                  <strong>{count}</strong>
                </div>
              );
            })}
          </div>
        </article>

        <article className="analytics-panel health-panel">
          <div className="analytics-panel-heading">
            <div>
              <p className="eyebrow">SENDER HEALTH</p>
              <h2>Delivery signals</h2>
            </div>
            <span className={"health-badge health-" + healthLevel}>{healthLabel}</span>
          </div>
          {state?.pauseReason ? (
            <p className="health-pause-reason">
              Paused for {state.pauseReason.replace(/_/g, " ")}
              {state.lastError ? ": " + state.lastError : ""}.
            </p>
          ) : null}
          <div className="health-window-grid">
            {[
              { label: "Last 7 days", value: analytics.health7Days },
              { label: "Last 30 days", value: analytics.health30Days },
            ].map((window) => (
              <div className="health-window" key={window.label}>
                <strong>{window.label}</strong>
                <span>{window.value.total} messages</span>
                <dl>
                  <div>
                    <dt>Delivered</dt>
                    <dd>
                      {window.value.delivered} · {rateLabel(window.value.deliveredRate)}
                    </dd>
                  </div>
                  <div>
                    <dt>Bounced</dt>
                    <dd>
                      {window.value.bounced} · {rateLabel(window.value.bounceRate)}
                    </dd>
                  </div>
                  <div>
                    <dt>Complaints</dt>
                    <dd>
                      {window.value.complaints} · {rateLabel(window.value.complaintRate)}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
          {!analytics.health30Days.total ? (
            <p className="analytics-empty-note">
              Delivery rates will appear after sending begins.
            </p>
          ) : null}
        </article>

        <article className="analytics-panel automation-panel">
          <div className="analytics-panel-heading">
            <div>
              <p className="eyebrow">DAILY AUTOMATION</p>
              <h2>Preparation status</h2>
            </div>
            <span
              className={
                "automation-result automation-result-" +
                (automation?.lastOutcome ?? "waiting")
              }
            >
              {automation?.lastOutcome ?? "Waiting"}
            </span>
          </div>
          {automationDate ? (
            <p>Last run: {automationDate}</p>
          ) : (
            <p>The protected daily scheduler has not completed a run yet.</p>
          )}
          {automation?.lastOutcome === "failed" ? (
            <p className="form-error">
              {automation.lastError ?? "Daily lead preparation failed."}
            </p>
          ) : null}
          {automation?.lastSummary ? (
            <ul className="automation-summary-list">
              <li>
                {automation.lastSummary.pendingAfter ?? 0} drafts waiting for review
              </li>
              <li>
                {automation.lastSummary.approvedWaiting ?? 0} approved and waiting to send
              </li>
              <li>
                {automation.lastSummary.replies ?? 0} replies and{" "}
                {automation.lastSummary.bounces ?? 0} bounces today
              </li>
            </ul>
          ) : null}
          {automation?.lastSummary?.summaryEmailStatus === "failed" ? (
            <p className="form-error">
              {automation.lastSummary.summaryEmailError ?? "Daily summary email failed."}
            </p>
          ) : automation?.lastSummary?.summaryEmailStatus === "not_configured" ? (
            <p className="analytics-empty-note">Owner summary email is not configured.</p>
          ) : automation?.lastSummary?.summaryEmailStatus === "sent" ? (
            <p className="analytics-empty-note">Daily summary email sent to the owner.</p>
          ) : null}
        </article>

        <article className="analytics-panel breakdown-panel">
          <div className="analytics-panel-heading">
            <div>
              <p className="eyebrow">RESPONSE INSIGHTS</p>
              <h2>Reply rates by niche</h2>
            </div>
          </div>
          <AnalyticsBreakdown rows={analytics.byNiche} />
        </article>

        <article className="analytics-panel breakdown-panel">
          <div className="analytics-panel-heading">
            <div>
              <p className="eyebrow">MARKET INSIGHTS</p>
              <h2>Reply rates by country</h2>
            </div>
          </div>
          <AnalyticsBreakdown rows={analytics.byCountry} />
        </article>
      </section>

      <section className="setup-panel" id="setup">
        <div className="setup-panel-main">
          <div className="panel-heading-row">
            <div>
              <div className="eyebrow">
                <span className="setup-indicator" /> YOUR NEXT STEPS
              </div>
              <h2>Your review desk is ready</h2>
              <p>
                The hosted daily scheduler will prepare leads from your active target
                profiles.
              </p>
            </div>
            <div
              className="progress-ring"
              aria-label="Two of three workspace steps ready"
            >
              <span>
                2<span className="progress-slash">/</span>3
              </span>
            </div>
          </div>

          <ol className="setup-step-list">
            {setupSteps.map((step) => (
              <li className={`setup-step setup-step-${step.state}`} key={step.number}>
                <span className="step-number">
                  {step.state === "complete" ? (
                    <span aria-hidden="true">✓</span>
                  ) : (
                    step.number
                  )}
                </span>
                <div className="step-copy">
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </div>
                {step.state === "complete" ? (
                  <span className="step-tag">READY</span>
                ) : (
                  <span className="step-lock" aria-hidden="true">
                    ⌑
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>

        <aside className="setup-panel-aside">
          <div className="aside-topline">
            <span className="aside-icon" aria-hidden="true">
              ✳
            </span>
            <span>YOUR DAILY RHYTHM</span>
          </div>
          <h3>
            Ten minutes.
            <br />A little more momentum.
          </h3>
          <div className="daily-rhythm-list">
            <div>
              <span>01</span>
              <p>Review thoughtful drafts</p>
              <b>~5 min</b>
            </div>
            <div>
              <span>02</span>
              <p>Approve the ones that fit</p>
              <b>~3 min</b>
            </div>
            <div>
              <span>03</span>
              <p>Check on conversations</p>
              <b>~2 min</b>
            </div>
          </div>
          <div className="aside-footnote">
            <span className="aside-check" aria-hidden="true">
              ✓
            </span>{" "}
            Nothing sends without your say-so.
          </div>
        </aside>
      </section>

      <section className="guardrail-row" aria-label="Outreach guardrails">
        <div className="guardrail-heading">
          <span className="guardrail-shield" aria-hidden="true">
            ◇
          </span>
          <div>
            <h2>Built for careful outreach</h2>
            <p>Your reputation matters as much as your pipeline.</p>
          </div>
        </div>
        <div className="guardrail-pills">
          <span>
            <i /> Owner approval required
          </span>
          <span>
            <i /> Low daily sending cap
          </span>
          <span>
            <i /> No tracking pixels
          </span>
        </div>
      </section>

      <footer className="workspace-footer">
        <span>
          fieldnote <i>·</i> your private outreach desk
        </span>
        <span>
          Build phase <b>09</b>
        </span>
      </footer>
    </div>
  );
}
