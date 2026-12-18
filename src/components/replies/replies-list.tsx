"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { LEAD_STATUS_LABELS, type LeadStatus } from "@/lib/leads/constants";
import {
  REPLY_KIND_LABELS,
  gmailComposeLink,
  mailtoLink,
  type ReplyKind,
} from "@/lib/replies/suggest";

export type ReplyItem = {
  /** Opens the portfolio Studio's sample builder, prefilled for this business. */
  sampleUrl: string;
  sentEmailId: string;
  leadId: string;
  companyName: string;
  location: string;
  leadStatus: LeadStatus;
  sentAt: string | null;
  repliedAt: string | null;
  sentTo: string;
  sentSubject: string;
  sentBody: string;
  replyFrom: string;
  replySubject: string;
  replyText: string;
  kind: ReplyKind;
  suggestion: string;
};

function formatWhen(value: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

/** The part of the sent email before the signature and compliance footer. */
function sentMessageOnly(body: string) {
  const cut = body.search(/\n\nIf this isn’t relevant, reply/);
  const message = cut >= 0 ? body.slice(0, cut) : body;
  return message.trim();
}

function ReplyCard({ item }: { item: ReplyItem }) {
  const router = useRouter();
  const [text, setText] = useState(item.suggestion);
  const [status, setStatus] = useState<LeadStatus>(item.leadStatus);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy was blocked by the browser. Select the text and copy it.");
    }
  }

  async function mark(next: "interested" | "not_interested") {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/leads/${item.leadId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        setError(result.error ?? "The status could not be updated.");
        return;
      }
      setStatus(next);
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="reply-card">
      <header className="reply-card-head">
        <div>
          <Link href={`/leads/${item.leadId}`}>
            <strong>{item.companyName}</strong>
          </Link>
          <small>
            {[
              item.location,
              item.repliedAt ? `replied ${formatWhen(item.repliedAt)}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
        <div className="reply-pills">
          <span className={`reply-kind reply-kind-${item.kind}`}>
            {REPLY_KIND_LABELS[item.kind]}
          </span>
          <span className={`lead-status-pill status-${status}`}>
            {LEAD_STATUS_LABELS[status]}
          </span>
        </div>
      </header>

      <div className="reply-thread">
        <details className="reply-sent">
          <summary>
            Your email · <strong>{item.sentSubject}</strong>
            {item.sentAt ? ` · sent ${formatWhen(item.sentAt)}` : ""}
          </summary>
          <pre>
            {sentMessageOnly(item.sentBody) ||
              "The original text is no longer available."}
          </pre>
        </details>

        <div className="reply-theirs">
          <span className="reply-label">Their reply · from {item.replyFrom}</span>
          <blockquote>
            {item.replyText ||
              "This lead was marked as replied by hand, so there’s no message text here."}
          </blockquote>
        </div>
      </div>

      <label className="form-field reply-answer">
        <span>Suggested answer (edit before sending)</span>
        <textarea
          rows={14}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <small>
          No prices are invented: it asks the questions you need for a fixed quote. Check
          the details fit before you send.
        </small>
      </label>

      <div className="reply-actions">
        <a
          className="button-primary"
          href={gmailComposeLink(item.replyFrom, item.replySubject, text)}
          target="_blank"
          rel="noreferrer"
        >
          Open in Gmail ↗
        </a>
        <a
          className="button-quiet"
          href={mailtoLink(item.replyFrom, item.replySubject, text)}
        >
          Open in email app
        </a>
        <a
          className="button-quiet"
          href={item.sampleUrl}
          target="_blank"
          rel="noreferrer"
        >
          Make a sample ↗
        </a>
        <button className="button-quiet" type="button" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy text"}
        </button>
        {status !== "interested" ? (
          <button
            className="button-quiet"
            type="button"
            disabled={saving}
            onClick={() => void mark("interested")}
          >
            Mark interested
          </button>
        ) : null}
        {status !== "not_interested" ? (
          <button
            className="button-quiet"
            type="button"
            disabled={saving}
            onClick={() => void mark("not_interested")}
          >
            Not interested
          </button>
        ) : null}
      </div>
      <p className="whatsapp-meta">
        Sends to {item.replyFrom}. Once you reply from your own email, the conversation
        continues there.
      </p>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  );
}

export function RepliesList({ items }: { items: ReplyItem[] }) {
  return (
    <div className="reply-list">
      {items.map((item) => (
        <ReplyCard item={item} key={item.sentEmailId} />
      ))}
    </div>
  );
}
