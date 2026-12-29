"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import type { EmailDraftDTO } from "@/lib/drafts/serialize";
import { groupedSiteFeatures, siteConflicts } from "@/lib/drafts/site-conflicts";

type QueueLead = {
  _id: string;
  companyName: string;
  contactName: string;
  email: string;
  website: string;
  city: string;
  country: string;
  niche: string;
  address: string;
  /** Lines quoted from their own website. */
  siteHighlights: string[];
  /** What research found on their site, e.g. "Ordering: Links to ubereats". */
  detectedTools: string[];
  homepageText: string;
  researchedAt: string;
  score: number;
  hasPermission: boolean;
  hasPhone: boolean;
  needSignals: { key: string; value: boolean; evidence: string }[];
};

export type ApprovalQueueItem = { draft: EmailDraftDTO; lead: QueueLead };

type Copy = { subject: string; body: string; reason: string };
type ApiError = { error?: string };
type EditResponse = { draft?: EmailDraftDTO } & ApiError;
type BulkResponse = {
  approvedIds?: string[];
  failures?: { id: string; error: string }[];
} & ApiError;
type AutomationStatus = {
  lastRunAt: string;
  outcome: string;
  error: string;
  summary: {
    searched: number;
    imported: number;
    enriched: number;
    verified: number;
    draftsCreated: number;
    followUpsCreated: number;
    failedLeads: number;
    noDraftReasons: { label: string; count: number }[];
    skippedReason?: string;
  } | null;
} | null;

function initialCopies(items: ApprovalQueueItem[]) {
  return Object.fromEntries(
    items.map(({ draft }) => [
      draft._id,
      { subject: draft.subject, body: draft.body, reason: "" },
    ]),
  ) as Record<string, Copy>;
}

export function ApprovalQueue({
  initialItems,
  initialApprovedWaiting,
  initialTotalPending,
  initialNeedPermission,
  initialSentToday,
  dailyLimit,
  lastAutomation,
}: {
  initialItems: ApprovalQueueItem[];
  initialApprovedWaiting: number;
  initialTotalPending: number;
  initialNeedPermission: number;
  initialSentToday: number;
  dailyLimit: number;
  lastAutomation: AutomationStatus;
}) {
  const [items, setItems] = useState(initialItems);
  const [copies, setCopies] = useState(() => initialCopies(initialItems));
  const [selected, setSelected] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [approvedWaiting, setApprovedWaiting] = useState(initialApprovedWaiting);
  const [totalPending, setTotalPending] = useState(initialTotalPending);
  const [needPermission, setNeedPermission] = useState(initialNeedPermission);

  const visibleItems = useMemo(
    () => items.filter(({ draft }) => !skipped.includes(draft._id)),
    [items, skipped],
  );

  function updateCopy(id: string, field: keyof Copy, value: string) {
    setCopies((current) => ({
      ...current,
      [id]: { ...current[id], [field]: value },
    }));
  }

  function isDirty(item: ApprovalQueueItem, copy: Copy) {
    return copy.subject !== item.draft.subject || copy.body !== item.draft.body;
  }

  async function saveCopy(item: ApprovalQueueItem, copy: Copy) {
    const response = await fetch(`/api/drafts/${item.draft._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: copy.subject, body: copy.body }),
    });
    const result = (await response.json()) as EditResponse;
    if (!response.ok || !result.draft) {
      return result.error ?? "The edits could not be saved.";
    }
    setItems((current) =>
      current.map((entry) =>
        entry.draft._id === item.draft._id ? { ...entry, draft: result.draft! } : entry,
      ),
    );
    setCopies((current) => ({
      ...current,
      [item.draft._id]: {
        ...current[item.draft._id],
        subject: result.draft!.subject,
        body: result.draft!.body,
      },
    }));
    return "";
  }

  function removePending(ids: string[]) {
    const blocked = items.filter(
      ({ draft, lead }) => ids.includes(draft._id) && !lead.hasPermission,
    ).length;
    setNeedPermission((current) => Math.max(0, current - blocked));
    setItems((current) => current.filter(({ draft }) => !ids.includes(draft._id)));
    setSelected((current) => current.filter((id) => !ids.includes(id)));
    setSkipped((current) => current.filter((id) => !ids.includes(id)));
    setTotalPending((current) => Math.max(0, current - ids.length));
  }

  async function approveOne(item: ApprovalQueueItem) {
    const id = item.draft._id;
    const copy = copies[id];
    if (copy && isDirty(item, copy)) {
      const saveError = await saveCopy(item, copy);
      if (saveError) return saveError;
    }
    const response = await fetch(`/api/drafts/${id}/approve`, { method: "POST" });
    const result = (await response.json()) as ApiError;
    if (!response.ok) return result.error ?? "The draft could not be approved.";
    removePending([id]);
    setApprovedWaiting((current) => current + 1);
    return "";
  }

  async function handleSave(item: ApprovalQueueItem) {
    const id = item.draft._id;
    const copy = copies[id];
    if (!copy) return;
    setBusy(`${id}:save`);
    setMessage("");
    setErrors((current) => ({ ...current, [id]: "" }));
    try {
      const error = await saveCopy(item, copy);
      if (error) setErrors((current) => ({ ...current, [id]: error }));
      else setMessage(`Edits saved for ${item.lead.companyName}.`);
    } catch {
      setErrors((current) => ({
        ...current,
        [id]: "Could not reach the app. Try again.",
      }));
    } finally {
      setBusy("");
    }
  }

  async function handleApprove(item: ApprovalQueueItem) {
    const id = item.draft._id;
    setBusy(`${id}:approve`);
    setMessage("");
    setErrors((current) => ({ ...current, [id]: "" }));
    try {
      const error = await approveOne(item);
      if (error) setErrors((current) => ({ ...current, [id]: error }));
    } catch {
      setErrors((current) => ({
        ...current,
        [id]: "Could not reach the app. Try again.",
      }));
    } finally {
      setBusy("");
    }
  }

  async function handleReject(item: ApprovalQueueItem) {
    const id = item.draft._id;
    const reason = copies[id]?.reason.trim() ?? "";
    if (!reason) {
      setErrors((current) => ({
        ...current,
        [id]: "Add a short reason before rejecting this draft.",
      }));
      return;
    }
    setBusy(`${id}:reject`);
    setMessage("");
    setErrors((current) => ({ ...current, [id]: "" }));
    try {
      const response = await fetch(`/api/drafts/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const result = (await response.json()) as ApiError;
      if (!response.ok) {
        setErrors((current) => ({
          ...current,
          [id]: result.error ?? "The draft could not be rejected.",
        }));
        return;
      }
      removePending([id]);
      setMessage(`Rejected the draft for ${item.lead.companyName}.`);
    } catch {
      setErrors((current) => ({
        ...current,
        [id]: "Could not reach the app. Try again.",
      }));
    } finally {
      setBusy("");
    }
  }

  async function handleBulkApprove() {
    const targets = visibleItems.filter(({ draft }) => selected.includes(draft._id));
    if (!targets.length) return;
    setBusy("bulk");
    setMessage("");
    setErrors({});
    try {
      const readyIds: string[] = [];
      for (const item of targets) {
        const copy = copies[item.draft._id];
        if (copy && isDirty(item, copy)) {
          const saveError = await saveCopy(item, copy);
          if (saveError) {
            setErrors((current) => ({ ...current, [item.draft._id]: saveError }));
            continue;
          }
        }
        readyIds.push(item.draft._id);
      }
      if (!readyIds.length) return;

      const response = await fetch("/api/drafts/bulk-approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: readyIds }),
      });
      const result = (await response.json()) as BulkResponse;
      if (!response.ok) {
        setMessage(result.error ?? "The selected drafts could not be approved.");
        return;
      }
      const approvedIds = result.approvedIds ?? [];
      if (approvedIds.length) {
        removePending(approvedIds);
        setApprovedWaiting((current) => current + approvedIds.length);
        setMessage(
          `${approvedIds.length} draft${approvedIds.length === 1 ? "" : "s"} approved and waiting.`,
        );
      }
      for (const failure of result.failures ?? []) {
        setErrors((current) => ({ ...current, [failure.id]: failure.error }));
      }
    } catch {
      setMessage("Could not reach the app. Try again.");
    } finally {
      setBusy("");
    }
  }

  function toggleSelected(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  }

  return (
    <>
      <div className="queue-metrics" aria-label="Queue status">
        <div>
          <span>WAITING FOR REVIEW</span>
          <strong>{Math.max(0, totalPending - needPermission)}</strong>
          {needPermission ? (
            <small>
              {needPermission} more need permission before you can approve them
            </small>
          ) : null}
        </div>
        <div>
          <span>APPROVED AND WAITING</span>
          <strong>{approvedWaiting}</strong>
        </div>
        <div>
          <span>SENT TODAY</span>
          <strong>
            {initialSentToday} / {dailyLimit}
          </strong>
          <small>Workspace daily limit with warm-up applied</small>
        </div>
      </div>

      <section className="automation-status" aria-label="Daily preparation status">
        <span className="automation-status-icon" aria-hidden="true">
          ◷
        </span>
        <div>
          <strong>Daily lead preparation</strong>
          {lastAutomation ? (
            lastAutomation.outcome === "failed" ? (
              <p>
                Last run{" "}
                {new Intl.DateTimeFormat("en-NG", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Africa/Lagos",
                }).format(new Date(lastAutomation.lastRunAt))}{" "}
                needs attention. {lastAutomation.error}
              </p>
            ) : (
              <p>
                Last run{" "}
                {new Intl.DateTimeFormat("en-NG", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Africa/Lagos",
                }).format(new Date(lastAutomation.lastRunAt))}
                . {lastAutomation.summary?.draftsCreated ?? 0} initial drafts and{" "}
                {lastAutomation.summary?.followUpsCreated ?? 0} follow-ups added,{" "}
                {lastAutomation.summary?.imported ?? 0} new businesses found.
                {lastAutomation.summary?.failedLeads
                  ? ` ${lastAutomation.summary.failedLeads} lead${lastAutomation.summary.failedLeads === 1 ? "" : "s"} could not be prepared.`
                  : ""}
                {lastAutomation.summary?.skippedReason
                  ? ` ${lastAutomation.summary.skippedReason}`
                  : ""}
                {lastAutomation.summary?.noDraftReasons.length
                  ? ` No draft for: ${lastAutomation.summary.noDraftReasons
                      .map((entry) => `${entry.label.toLowerCase()} (${entry.count})`)
                      .join("; ")}.`
                  : ""}
              </p>
            )
          ) : (
            <p>
              Searches around the world and in your saved searches. The hosted daily
              schedule still needs to be connected.
            </p>
          )}
        </div>
      </section>

      {message ? (
        <p className="queue-message" role="status">
          {message}
        </p>
      ) : null}
      {visibleItems.length ? (
        <>
          <div className="queue-bulk-toolbar">
            <label>
              <input
                type="checkbox"
                checked={
                  visibleItems.length > 0 &&
                  visibleItems.every(({ draft }) => selected.includes(draft._id))
                }
                onChange={(event) =>
                  setSelected(
                    event.target.checked
                      ? visibleItems.map(({ draft }) => draft._id)
                      : [],
                  )
                }
                aria-label="Select all visible drafts"
              />
              <span>Select all visible ({visibleItems.length})</span>
            </label>
            <button
              className="button-secondary"
              type="button"
              onClick={() => void handleBulkApprove()}
              disabled={busy !== "" || selected.length === 0}
            >
              {busy === "bulk" ? "Approving…" : `Approve selected (${selected.length})`}
            </button>
          </div>
          <div className="approval-card-list">
            {visibleItems.map((item) => {
              const { draft, lead } = item;
              const copy = copies[draft._id] ?? {
                subject: draft.subject,
                body: draft.body,
                reason: "",
              };
              const dirty = isDirty(item, copy);
              const signals = lead.needSignals.filter(
                (signal) => signal.value && signal.evidence,
              );
              const hasOnSite = groupedSiteFeatures(lead.detectedTools);
              const conflicts = siteConflicts(copy.body, lead.detectedTools);

              return (
                <article className="approval-card" key={draft._id}>
                  <div className="approval-card-topline">
                    <label className="approval-select">
                      <input
                        type="checkbox"
                        checked={selected.includes(draft._id)}
                        onChange={() => toggleSelected(draft._id)}
                        aria-label={`Select ${lead.companyName}`}
                      />
                      <span>Select</span>
                    </label>
                    <span className="draft-sequence-label">
                      {draft.sequenceStep === 0
                        ? "Initial email"
                        : "Follow-up " + draft.sequenceStep}
                    </span>
                    <span className="approval-score">
                      {lead.score} <small>/ 100</small>
                    </span>
                  </div>

                  <div className="approval-business-heading">
                    <div>
                      <p className="eyebrow">{lead.niche || "BUSINESS LEAD"}</p>
                      <h2>{lead.companyName}</h2>
                      <p>
                        {[
                          lead.contactName,
                          [lead.city, lead.country].filter(Boolean).join(", "),
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Contact and location not added"}
                      </p>
                    </div>
                    <div className="approval-lead-links">
                      {lead.website ? (
                        <a href={lead.website} target="_blank" rel="noreferrer">
                          Business website ↗
                        </a>
                      ) : null}
                      <Link href={`/leads/${lead._id}`}>Open lead record ↗</Link>
                    </div>
                  </div>

                  <div className="approval-about">
                    <p className="eyebrow">ABOUT THIS BUSINESS</p>
                    {conflicts.length ? (
                      <p className="approval-conflict" role="alert">
                        <strong>Check before approving.</strong> This email mentions{" "}
                        {conflicts.map((item) => item.feature.toLowerCase()).join(" and ")}
                        , but their website already seems to have it (
                        {conflicts.map((item) => item.evidence).join("; ")}).
                      </p>
                    ) : null}
                    {lead.website ? (
                      <>
                        <div>
                          <span>In their own words</span>
                          {lead.siteHighlights.length ? (
                            <ul className="approval-quotes">
                              {lead.siteHighlights.map((line) => (
                                <li key={line}>“{line}”</li>
                              ))}
                            </ul>
                          ) : (
                            <p>Nothing short enough to quote was found on their site.</p>
                          )}
                        </div>
                        <div>
                          <span>Their site already has</span>
                          {hasOnSite.length ? (
                            <ul className="approval-has">
                              {hasOnSite.map((item) => (
                                <li key={`${item.feature}:${item.evidence}`}>
                                  <strong>{item.feature}</strong> {item.evidence}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>No booking, reservations, ordering, quote form, or login was found.</p>
                          )}
                        </div>
                        {lead.homepageText ? (
                          <details>
                            <summary>Read what their homepage says</summary>
                            <p className="approval-homepage">{lead.homepageText}</p>
                          </details>
                        ) : null}
                        <p className="approval-about-note">
                          {lead.researchedAt
                            ? `Researched ${new Date(lead.researchedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}. `
                            : ""}
                          Open their website to be sure before you approve.
                        </p>
                      </>
                    ) : (
                      <p>
                        No website on record. All we know is from their map listing:{" "}
                        {[lead.niche, lead.address, lead.city].filter(Boolean).join(", ") ||
                          "name and email only"}
                        .
                      </p>
                    )}
                  </div>

                  <div className="approval-evidence">
                    <p className="eyebrow">WHY THIS LEAD</p>
                    {signals.length ? (
                      <ul>
                        {signals.map((signal) => (
                          <li key={`${signal.key}:${signal.evidence}`}>
                            <strong>
                              {signal.key.replace(/_/g, " ")}
                              {signal.key === draft.findingKey ? (
                                <em className="approval-used"> · used in this email</em>
                              ) : null}
                            </strong>
                            <span>{signal.evidence}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>Research observation: {draft.personalizationNote}</p>
                    )}
                  </div>

                  <div className="approval-email-details">
                    <div>
                      <span>TO</span>
                      <strong>{lead.email}</strong>
                    </div>
                    {lead.hasPermission ? null : (
                      <p className="form-error" role="note">
                        Your outreach rule needs recorded permission for this address, so
                        it can’t be approved yet.{" "}
                        <Link href={`/leads/${lead._id}`}>Record it on the lead</Link> or
                        change the rule in <Link href="/settings">Settings</Link>.
                        {lead.hasPhone ? (
                          <>
                            {" "}
                            They list a phone number, so you can{" "}
                            <Link href="/whatsapp">ask them on WhatsApp first</Link>.
                          </>
                        ) : null}
                      </p>
                    )}
                    <label className="form-field">
                      <span>Subject</span>
                      <input
                        value={copy.subject}
                        maxLength={120}
                        onChange={(event) =>
                          updateCopy(draft._id, "subject", event.target.value)
                        }
                        aria-label={`Email subject for ${lead.companyName}`}
                      />
                    </label>
                    <label className="form-field approval-body-field">
                      <span>Email body</span>
                      <textarea
                        value={copy.body}
                        maxLength={4000}
                        rows={12}
                        onChange={(event) =>
                          updateCopy(draft._id, "body", event.target.value)
                        }
                        aria-label={`Email body for ${lead.companyName}`}
                      />
                    </label>
                    <div className="approval-copy-meta">
                      <span>{draft.personalizationNote}</span>
                      <small>
                        Drafted with {draft.model}
                        {draft.editedByOwner ? " · edited" : ""}
                      </small>
                    </div>
                  </div>

                  <label className="form-field rejection-reason-field">
                    <span>Reason for rejecting (required to reject)</span>
                    <input
                      value={copy.reason}
                      maxLength={500}
                      placeholder="e.g. Evidence is too weak"
                      onChange={(event) =>
                        updateCopy(draft._id, "reason", event.target.value)
                      }
                    />
                  </label>

                  {errors[draft._id] ? (
                    <p className="form-error" role="alert">
                      {errors[draft._id]}
                    </p>
                  ) : null}
                  <div className="approval-actions">
                    <button
                      className="button-secondary"
                      type="button"
                      onClick={() => void handleSave(item)}
                      disabled={busy !== "" || !dirty}
                    >
                      {busy === `${draft._id}:save` ? "Saving…" : "Save edits"}
                    </button>
                    <button
                      className="button-primary"
                      type="button"
                      onClick={() => void handleApprove(item)}
                      disabled={busy !== ""}
                    >
                      {busy === `${draft._id}:approve` ? "Approving…" : "Approve"}
                      {busy !== `${draft._id}:approve` ? (
                        <span aria-hidden="true">→</span>
                      ) : null}
                    </button>
                    <button
                      className="button-danger"
                      type="button"
                      onClick={() => void handleReject(item)}
                      disabled={busy !== ""}
                    >
                      Reject
                    </button>
                    <button
                      className="button-text"
                      type="button"
                      onClick={() => setSkipped((current) => [...current, draft._id])}
                      disabled={busy !== ""}
                    >
                      Skip for now
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <section className="queue-empty-state">
          <span className="queue-empty-mark" aria-hidden="true">
            ✳
          </span>
          <p className="eyebrow">
            {totalPending ? "PAUSED FOR NOW" : "NOTHING TO REVIEW YET"}
          </p>
          <h2>
            {totalPending
              ? "You’ve reached the end of this review session."
              : "Your next introductions will show up here."}
          </h2>
          <p>
            {totalPending
              ? "Skipped drafts stay pending and will be here when you return."
              : "Drafts appear after research and email checks. Daily preparation uses your active saved profiles once the hosted schedule is connected."}
          </p>
          {totalPending ? (
            <button
              className="button-secondary"
              type="button"
              onClick={() => setSkipped([])}
            >
              Show skipped drafts again
            </button>
          ) : (
            <Link className="button-primary" href="/search">
              Open lead search <span aria-hidden="true">→</span>
            </Link>
          )}
        </section>
      )}
    </>
  );
}
