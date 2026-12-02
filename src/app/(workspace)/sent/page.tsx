import Link from "next/link";
import { connection } from "next/server";

import { SendNowButton } from "@/components/settings/send-now-button";
import { Pagination } from "@/components/ui/pagination";
import { connectToDatabase } from "@/lib/db";
import { PAGE_SIZES, pageWindow, parsePage } from "@/lib/pagination";
import { EmailDraft } from "@/models/EmailDraft";
import { SendingState } from "@/models/SendingState";
import { SentEmail } from "@/models/SentEmail";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export const metadata = { title: "Sent" };

const statusLabels: Record<string, string> = {
  sending: "Sending",
  retrying: "Retry scheduled",
  sent: "Accepted by provider",
  delivered: "Delivered",
  bounced: "Bounced",
  complained: "Complaint",
  failed: "Needs attention",
};

function formatDate(value: Date | undefined, timeZone: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(value);
}

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SentPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  await connectToDatabase();
  const totalRecords = await SentEmail.estimatedDocumentCount();
  const pager = pageWindow(totalRecords, parsePage(params.page), PAGE_SIZES.sent);
  const [records, approvedCount, state, settings] = await Promise.all([
    SentEmail.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip(pager.skip)
      .limit(pager.pageSize)
      .populate("leadId", "companyName city")
      .lean(),
    EmailDraft.countDocuments({ status: { $in: ["approved", "scheduled"] } }),
    SendingState.findOne({ key: "owner" }).lean(),
    WorkspaceSettings.findOne({ key: "owner" }).select("timeZone").lean(),
  ]);
  const timeZone = settings?.timeZone || "Africa/Lagos";

  return (
    <div className="page-stack sent-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">OUTREACH ACTIVITY</p>
          <h1>
            Sent<span className="heading-period">.</span>
          </h1>
          <p>
            Approved initial emails and follow-ups are sent gradually within your
            configured weekday window.
          </p>
        </div>
      </div>

      <section className="sent-status-panel">
        <div>
          <span className={`status-dot${state?.paused ? "" : " status-dot-ready"}`} />
          <strong>
            {state?.paused
              ? "Sending paused"
              : "Approved drafts wait for the protected scheduler"}
          </strong>
          {state?.pauseReason ? (
            <p>Paused for: {state.pauseReason.replace(/_/g, " ")}.</p>
          ) : null}
        </div>
        <Link className="button-secondary" href="/settings">
          Sending settings
        </Link>
      </section>

      <section className="sent-queue-summary">
        <strong>{approvedCount}</strong>
        <div>
          <b>Approved and waiting</b>
          <p>Only initial emails and follow-ups you approved can enter this queue.</p>
        </div>
        <Link href="/queue">Review drafts →</Link>
      </section>

      <SendNowButton disabled={approvedCount === 0} />

      <section className="sent-record-list" aria-label="Email activity">
        <div className="sent-record-heading">
          <h2>Recent email activity</h2>
          <span>Newest first</span>
        </div>
        {records.length ? (
          <div className="sent-records">
            {records.map((record) => {
              const lead = record.leadId as unknown as {
                _id: { toString(): string };
                companyName?: string;
                city?: string;
              } | null;
              return (
                <article className="sent-record" key={record._id.toString()}>
                  <div className="sent-record-main">
                    <div className="sent-record-title-row">
                      <h3>{record.subject}</h3>
                      {record.sequenceStep > 0 ? (
                        <span className="sent-sequence-label">
                          Follow-up {record.sequenceStep}
                        </span>
                      ) : (
                        <span className="sent-sequence-label">Initial email</span>
                      )}
                      <span className={`sent-status sent-status-${record.status}`}>
                        {statusLabels[record.status] ?? record.status}
                      </span>
                      {record.repliedAt ? (
                        <span className="sent-status sent-status-replied">Replied</span>
                      ) : null}
                    </div>
                    <p>
                      To <strong>{record.to}</strong>
                      {lead?.companyName ? (
                        <>
                          {" "}
                          ·{" "}
                          <Link href={`/leads/${lead._id.toString()}`}>
                            {lead.companyName}
                          </Link>
                        </>
                      ) : null}
                      {lead?.city ? ` · ${lead.city}` : ""}
                    </p>
                    {record.replySnippet ? (
                      <blockquote className="sent-reply-snippet">
                        {record.replySnippet.slice(0, 280)}
                        {record.replySnippet.length > 280 ? "…" : ""}
                      </blockquote>
                    ) : null}
                  </div>
                  <div className="sent-record-meta">
                    <span>
                      {record.deliveredAt
                        ? `Delivered ${formatDate(record.deliveredAt, timeZone)}`
                        : record.sentAt
                          ? `Sent ${formatDate(record.sentAt, timeZone)}`
                          : `Updated ${formatDate(record.updatedAt, timeZone)}`}
                    </span>
                    {record.nextAttemptAt ? (
                      <span>
                        Retry after {formatDate(record.nextAttemptAt, timeZone)}
                      </span>
                    ) : null}
                    {record.error ? (
                      <span className="sent-record-error">{record.error}</span>
                    ) : null}
                  </div>
                </article>
              );
            })}
            <Pagination basePath="/sent" pager={pager} noun="emails" />
          </div>
        ) : (
          <div className="sent-empty-state">
            <span aria-hidden="true">✉</span>
            <h3>No send activity yet</h3>
            <p>
              Once email settings and a hosted scheduler are configured, approved drafts
              will appear here.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
