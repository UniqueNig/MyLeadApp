"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { Finding } from "@/lib/drafts/findings";
import {
  SAMPLE_LINK_PLACEHOLDER,
  shareSampleMessage,
  suggestWhatsappReply,
} from "@/lib/replies/suggest";
import {
  WHATSAPP_STAGE_LABELS,
  whatsappLink,
  type WhatsappStage,
} from "@/lib/whatsapp/outreach";

export type WhatsappReplyItem = {
  /** Opens the portfolio Studio's sample builder, prefilled for this business. */
  sampleUrl: string;
  leadId: string;
  companyName: string;
  location: string;
  phone: string;
  digits: string | null;
  stage: WhatsappStage;
  messagedAt: string | null;
  respondedAt: string | null;
  sentText: string;
  sentTextIsExact: boolean;
  followUpText: string;
  replyText: string;
  finding: Finding;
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

function WhatsappReplyCard({ item }: { item: WhatsappReplyItem }) {
  const router = useRouter();
  const [reply, setReply] = useState(item.replyText);
  const [savedReply, setSavedReply] = useState(item.replyText);
  const [answer, setAnswer] = useState(() =>
    suggestWhatsappReply({
      replyText: item.replyText,
      companyName: item.companyName,
      finding: item.finding,
    }),
  );
  const [stage, setStage] = useState<WhatsappStage>(item.stage);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function post(body: Record<string, string>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/leads/${item.leadId}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "That could not be saved.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveReply() {
    if (await post({ action: "save_reply", replyText: reply.slice(0, 2000) })) {
      setSavedReply(reply);
      if (stage === "messaged" || stage === "followed_up") setStage("replied");
      setAnswer(
        suggestWhatsappReply({
          replyText: reply,
          companyName: item.companyName,
          finding: item.finding,
        }),
      );
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy was blocked by the browser. Select the text and copy it.");
    }
  }

  const needsLink = answer.includes(SAMPLE_LINK_PLACEHOLDER);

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
              item.phone,
              item.respondedAt ? `replied ${formatWhen(item.respondedAt)}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
        <div className="reply-pills">
          <span className="reply-kind reply-kind-whatsapp">WhatsApp</span>
          <span className="email-status-pill">{WHATSAPP_STAGE_LABELS[stage]}</span>
        </div>
      </header>

      <div className="reply-thread">
        <details className="reply-sent">
          <summary>
            Your message{item.messagedAt ? ` · sent ${formatWhen(item.messagedAt)}` : ""}
            {item.sentTextIsExact ? "" : " · rebuilt from today’s template"}
          </summary>
          <pre>{item.sentText}</pre>
          {item.followUpText ? (
            <>
              <p className="reply-label">Your follow-up</p>
              <pre>{item.followUpText}</pre>
            </>
          ) : null}
        </details>

        <label className="form-field">
          <span>Their reply (paste it from WhatsApp)</span>
          <textarea
            rows={4}
            maxLength={2000}
            value={reply}
            placeholder="e.g. Yes please, send it."
            onChange={(event) => setReply(event.target.value)}
          />
        </label>
        {reply.trim() !== savedReply.trim() ? (
          <div className="reply-actions">
            <button
              className="button-primary"
              type="button"
              disabled={busy}
              onClick={() => void saveReply()}
            >
              Save reply and suggest an answer
            </button>
          </div>
        ) : null}
      </div>

      <label className="form-field reply-answer">
        <span>Suggested answer (edit before sending)</span>
        <textarea
          rows={8}
          value={answer}
          placeholder="Paste their reply above to get a suggested answer."
          onChange={(event) => setAnswer(event.target.value)}
        />
        {needsLink ? (
          <small>
            Replace {SAMPLE_LINK_PLACEHOLDER} with the address of the sample you made.
          </small>
        ) : null}
      </label>

      <div className="reply-actions">
        {item.digits ? (
          <a
            className="button-primary"
            href={whatsappLink(item.digits, answer)}
            target="_blank"
            rel="noreferrer"
            aria-disabled={!answer.trim() || needsLink}
            onClick={(event) => {
              if (!answer.trim() || needsLink) event.preventDefault();
            }}
          >
            Open in WhatsApp ↗
          </a>
        ) : null}
        <button className="button-quiet" type="button" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy text"}
        </button>
        <button
          className="button-quiet"
          type="button"
          onClick={() => setAnswer(shareSampleMessage(item.companyName, item.finding))}
        >
          Use “share the sample” message
        </button>
        <a
          className="button-quiet"
          href={item.sampleUrl}
          target="_blank"
          rel="noreferrer"
        >
          Make a sample ↗
        </a>
        {stage !== "agreed" ? (
          <button
            className="button-quiet"
            type="button"
            disabled={busy}
            onClick={async () => {
              if (await post({ action: "agreed" })) setStage("agreed");
            }}
          >
            Agreed to an email
          </button>
        ) : (
          <Link className="button-quiet" href={`/leads/${item.leadId}`}>
            Add their email →
          </Link>
        )}
        <button
          className="button-quiet"
          type="button"
          disabled={busy}
          onClick={async () => {
            if (await post({ action: "declined" })) setStage("declined");
          }}
        >
          Not interested
        </button>
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  );
}

export function WhatsappReplies({ items }: { items: WhatsappReplyItem[] }) {
  return (
    <div className="reply-list">
      {items.map((item) => (
        <WhatsappReplyCard item={item} key={item.leadId} />
      ))}
    </div>
  );
}
