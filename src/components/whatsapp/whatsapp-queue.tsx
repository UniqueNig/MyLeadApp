"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  WHATSAPP_STAGE_LABELS,
  whatsappLink,
  type WhatsappStage,
} from "@/lib/whatsapp/outreach";

export type WhatsappQueueItem = {
  _id: string;
  companyName: string;
  city: string;
  niche: string;
  phone: string;
  digits: string;
  stage: WhatsappStage | null;
  messagedAt: string | null;
  followUpDueAt: string | null;
  followUpDue: boolean;
  opener: string;
  followUp: string;
};

type Action = WhatsappStage | "reset";

function formatDay(value: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(
    new Date(value),
  );
}

function QueueCard({
  item,
  mode,
}: {
  item: WhatsappQueueItem;
  mode: "new" | "followUp" | "waiting" | "replied";
}) {
  const router = useRouter();
  const initialText = mode === "followUp" ? item.followUp : item.opener;
  const [text, setText] = useState(initialText);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function record(action: Action) {
    setIsSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/leads/${item._id}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "The step could not be saved.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  const showMessage = mode === "new" || mode === "followUp";

  return (
    <article className="whatsapp-card">
      <header>
        <div>
          <Link href={`/leads/${item._id}`}>
            <strong>{item.companyName}</strong>
          </Link>
          <small>
            {[item.niche, item.city].filter(Boolean).join(" · ")} · {item.phone}
          </small>
        </div>
        {item.stage ? (
          <span className="email-status-pill">{WHATSAPP_STAGE_LABELS[item.stage]}</span>
        ) : null}
      </header>

      {item.messagedAt && !showMessage ? (
        <p className="whatsapp-meta">
          Messaged {formatDay(item.messagedAt)}
          {item.followUpDueAt ? ` · follow-up from ${formatDay(item.followUpDueAt)}` : ""}
        </p>
      ) : null}

      {showMessage ? (
        <label className="form-field">
          <span>{mode === "followUp" ? "Follow-up message" : "First message"}</span>
          <textarea
            rows={4}
            maxLength={1000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
      ) : null}

      <div className="whatsapp-actions">
        {showMessage ? (
          <a
            className="button-primary"
            href={whatsappLink(item.digits, text)}
            target="_blank"
            rel="noreferrer"
          >
            Open in WhatsApp ↗
          </a>
        ) : null}
        {mode === "new" ? (
          <button
            className="button-quiet"
            type="button"
            disabled={isSaving}
            onClick={() => void record("messaged")}
          >
            I sent it
          </button>
        ) : null}
        {mode === "followUp" ? (
          <>
            <button
              className="button-quiet"
              type="button"
              disabled={isSaving}
              onClick={() => void record("followed_up")}
            >
              I sent the follow-up
            </button>
            <button
              className="button-quiet"
              type="button"
              disabled={isSaving}
              onClick={() => void record("no_response")}
            >
              Close, no reply
            </button>
          </>
        ) : null}
        {mode === "waiting" || mode === "followUp" ? (
          <button
            className="button-quiet"
            type="button"
            disabled={isSaving}
            onClick={() => void record("replied")}
          >
            They replied
          </button>
        ) : null}
        {mode !== "new" && item.stage !== "agreed" ? (
          <>
            <button
              className="button-quiet"
              type="button"
              disabled={isSaving}
              onClick={() => void record("agreed")}
            >
              Agreed to an email
            </button>
            <button
              className="button-quiet"
              type="button"
              disabled={isSaving}
              onClick={() => void record("declined")}
            >
              Not interested
            </button>
          </>
        ) : null}
        {mode === "waiting" && item.stage === "followed_up" ? (
          <button
            className="button-quiet"
            type="button"
            disabled={isSaving}
            onClick={() => void record("no_response")}
          >
            Close, no reply
          </button>
        ) : null}
        {item.stage === "agreed" ? (
          <Link className="button-primary" href={`/leads/${item._id}`}>
            Add their email and permission →
          </Link>
        ) : null}
        {item.stage ? (
          <button
            className="button-quiet whatsapp-undo"
            type="button"
            disabled={isSaving}
            onClick={() => void record("reset")}
          >
            Undo
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  );
}

function Section({
  title,
  hint,
  items,
  mode,
}: {
  title: string;
  hint: string;
  items: WhatsappQueueItem[];
  mode: "new" | "followUp" | "waiting" | "replied";
}) {
  if (!items.length) return null;
  return (
    <section className="whatsapp-section">
      <div className="whatsapp-section-heading">
        <h2>
          {title} <span>{items.length}</span>
        </h2>
        <p>{hint}</p>
      </div>
      <div className="whatsapp-list">
        {items.map((item) => (
          <QueueCard item={item} mode={mode} key={item._id} />
        ))}
      </div>
    </section>
  );
}

export function WhatsappQueue({
  items,
  messagedToday,
  dailySuggestion,
  unreachableNumbers,
}: {
  items: WhatsappQueueItem[];
  messagedToday: number;
  dailySuggestion: number;
  unreachableNumbers: number;
}) {
  const replied = items.filter(
    (item) => item.stage === "replied" || item.stage === "agreed",
  );
  const followUpDue = items.filter((item) => item.followUpDue);
  const waiting = items.filter(
    (item) =>
      (item.stage === "messaged" && !followUpDue.includes(item)) ||
      item.stage === "followed_up",
  );
  const ready = items.filter((item) => !item.stage);
  const overLimit = messagedToday >= dailySuggestion;

  return (
    <>
      <section className={`whatsapp-summary${overLimit ? " whatsapp-summary-warn" : ""}`}>
        <strong>
          {messagedToday} / {dailySuggestion}
        </strong>
        <p>
          {overLimit
            ? "You’ve reached today’s suggested limit. Sending more risks WhatsApp flagging your number; continue tomorrow."
            : "Messages sent today. Keep it personal and under the suggested limit so WhatsApp doesn’t flag your number."}
        </p>
      </section>

      {!items.length ? (
        <section className="leads-empty-state">
          <p className="eyebrow">NOTHING TO MESSAGE</p>
          <h2>No phone-only leads yet</h2>
          <p>
            Leads appear here when a listing has a phone number but no email. Run a search
            on <Link href="/search">Find leads</Link>.
          </p>
        </section>
      ) : null}

      <Section
        title="Replied"
        hint="Ask for the best email, then add it with their permission on the lead."
        items={replied}
        mode="replied"
      />
      <Section
        title="Follow-up due"
        hint="One gentle nudge, then close it. Never message more than twice without a reply."
        items={followUpDue}
        mode="followUp"
      />
      <Section
        title="Ready to message"
        hint="Edit the text if you like, open WhatsApp, send it yourself, then click “I sent it”."
        items={ready}
        mode="new"
      />
      <Section
        title="Waiting for a reply"
        hint="Record their answer when they reply."
        items={waiting}
        mode="waiting"
      />

      {unreachableNumbers ? (
        <p className="whatsapp-meta">
          {unreachableNumbers} phone-only lead{unreachableNumbers === 1 ? "" : "s"} could
          not be converted to an international number (unknown country). Add the country
          code to the phone on the lead to include{" "}
          {unreachableNumbers === 1 ? "it" : "them"}.
        </p>
      ) : null}
    </>
  );
}
