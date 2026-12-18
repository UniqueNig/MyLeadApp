"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
  WHATSAPP_STAGE_LABELS,
  smsLink,
  whatsappLink,
  type WhatsappStage,
} from "@/lib/whatsapp/outreach";

export type WhatsappQueueItem = {
  /** Opens the portfolio Studio sample builder, prefilled for this business. */
  sampleUrl: string;
  _id: string;
  companyName: string;
  city: string;
  niche: string;
  phone: string;
  hasEmail: boolean;
  digits: string;
  stage: WhatsappStage | null;
  openedAt: string | null;
  messagedAt: string | null;
  followUpDueAt: string | null;
  followUpDue: boolean;
  opener: string;
  followUp: string;
};

type Action = WhatsappStage | "reset";
type Mode = "new" | "followUp" | "waiting" | "replied";

// Steps that move the card to another list; the card shows a confirmation and
// locks until the page refreshes, so a step can't be recorded twice.
const MOVES_CARD: Action[] = [
  "messaged",
  "followed_up",
  "replied",
  "agreed",
  "declined",
  "no_response",
  "not_on_whatsapp",
];

const DONE_TEXT: Partial<Record<Action, string>> = {
  messaged: "Marked as sent. It moves to “Waiting for a reply”.",
  followed_up: "Follow-up recorded. No more messages will be suggested.",
  replied:
    "Reply recorded. Paste their message on the Replies page to get a suggested answer.",
  agreed: "Great, they agreed. Add their email and permission on the lead.",
  declined: "Marked as not interested. It won’t be suggested again.",
  no_response: "Closed with no reply.",
  not_on_whatsapp: "Marked as not on WhatsApp and removed from the queue.",
};

function formatDay(value: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(
    new Date(value),
  );
}

function QueueCard({ item, mode }: { item: WhatsappQueueItem; mode: Mode }) {
  const router = useRouter();
  const initialText = mode === "followUp" ? item.followUp : item.opener;
  const [text, setText] = useState(initialText);
  const [stage, setStage] = useState<WhatsappStage | null>(item.stage);
  const [openedAt, setOpenedAt] = useState(item.openedAt);
  const [doneAction, setDoneAction] = useState<Action | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  async function record(action: Action) {
    if (inFlight.current || doneAction) return;
    inFlight.current = true;
    setIsSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/leads/${item._id}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Keep the exact text sent, so the Replies page can show it later.
        body: JSON.stringify(
          ["opened", "messaged", "followed_up"].includes(action)
            ? { action, text: text.slice(0, 2000) }
            : { action },
        ),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "The step could not be saved.");
        return;
      }
      if (action === "opened") {
        setStage("opened");
        setOpenedAt(new Date().toISOString());
      } else if (action === "reset") {
        setStage(null);
        setOpenedAt(null);
      } else if (MOVES_CARD.includes(action)) {
        setStage(action);
        setDoneAction(action);
      }
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      inFlight.current = false;
      setIsSaving(false);
    }
  }

  const locked = isSaving || Boolean(doneAction);
  const opened = stage === "opened";
  const showMessage = (mode === "new" || mode === "followUp") && !doneAction;

  return (
    <article className={`whatsapp-card${doneAction ? " whatsapp-card-done" : ""}`}>
      <header>
        <div>
          <Link href={`/leads/${item._id}`}>
            <strong>{item.companyName}</strong>
          </Link>
          <small>
            {[item.niche, item.city].filter(Boolean).join(" · ")} · {item.phone}
          </small>
        </div>
        {stage ? (
          <span className={`email-status-pill${opened ? " whatsapp-pill-opened" : ""}`}>
            {WHATSAPP_STAGE_LABELS[stage]}
          </span>
        ) : null}
      </header>

      {doneAction ? (
        <p className="form-success" role="status">
          ✓ {DONE_TEXT[doneAction]}
        </p>
      ) : null}

      {opened && openedAt && !doneAction ? (
        <p className="whatsapp-meta">
          Opened {formatDay(openedAt)}. Did the message go through?
        </p>
      ) : null}

      {item.messagedAt && !showMessage && !doneAction ? (
        <p className="whatsapp-meta">
          Messaged {formatDay(item.messagedAt)}
          {item.followUpDueAt ? ` · follow-up from ${formatDay(item.followUpDueAt)}` : ""}
        </p>
      ) : null}

      {showMessage && !opened ? (
        <label className="form-field">
          <span>{mode === "followUp" ? "Follow-up message" : "First message"}</span>
          <textarea
            rows={mode === "followUp" ? 8 : 15}
            maxLength={1000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
      ) : null}

      {!doneAction ? (
        <div className="whatsapp-actions">
          {mode === "new" && !opened ? (
            <a
              className="button-primary"
              href={whatsappLink(item.digits, text)}
              target="_blank"
              rel="noreferrer"
              aria-disabled={locked}
              onClick={(event) => {
                if (locked) {
                  event.preventDefault();
                  return;
                }
                void record("opened");
              }}
            >
              Open in WhatsApp ↗
            </a>
          ) : null}
          {mode === "followUp" ? (
            <a
              className="button-primary"
              href={whatsappLink(item.digits, text)}
              target="_blank"
              rel="noreferrer"
            >
              Open follow-up in WhatsApp ↗
            </a>
          ) : null}

          {mode === "new" && opened ? (
            <button
              className="button-primary"
              type="button"
              disabled={locked}
              onClick={() => void record("messaged")}
            >
              Yes, I sent it
            </button>
          ) : null}
          {mode === "new" ? (
            <button
              className="button-quiet"
              type="button"
              disabled={locked}
              onClick={() => void record("not_on_whatsapp")}
            >
              Not on WhatsApp
            </button>
          ) : null}
          {mode === "new" ? (
            <a className="button-quiet" href={smsLink(item.digits, text)}>
              Send as SMS instead
            </a>
          ) : null}

          {mode === "followUp" ? (
            <>
              <button
                className="button-quiet"
                type="button"
                disabled={locked}
                onClick={() => void record("followed_up")}
              >
                I sent the follow-up
              </button>
              <button
                className="button-quiet"
                type="button"
                disabled={locked}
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
              disabled={locked}
              onClick={() => void record("replied")}
            >
              They replied
            </button>
          ) : null}
          {mode !== "new" && stage !== "agreed" ? (
            <>
              <button
                className="button-quiet"
                type="button"
                disabled={locked}
                onClick={() => void record("agreed")}
              >
                Agreed to an email
              </button>
              <button
                className="button-quiet"
                type="button"
                disabled={locked}
                onClick={() => void record("declined")}
              >
                Not interested
              </button>
            </>
          ) : null}
          {mode === "waiting" && stage === "followed_up" ? (
            <button
              className="button-quiet"
              type="button"
              disabled={locked}
              onClick={() => void record("no_response")}
            >
              Close, no reply
            </button>
          ) : null}
          {stage === "agreed" ? (
            <Link className="button-primary" href={`/leads/${item._id}`}>
              {item.hasEmail
                ? "Record their permission →"
                : "Add their email and permission →"}
            </Link>
          ) : null}
          <a
            className="button-quiet"
            href={item.sampleUrl}
            target="_blank"
            rel="noreferrer"
          >
            Make a sample ↗
          </a>
          {stage ? (
            <button
              className="button-quiet whatsapp-undo"
              type="button"
              disabled={locked}
              onClick={() => void record("reset")}
            >
              Undo
            </button>
          ) : null}
        </div>
      ) : stage === "agreed" ? (
        <div className="whatsapp-actions">
          <Link className="button-primary" href={`/leads/${item._id}`}>
            {item.hasEmail
              ? "Record their permission →"
              : "Add their email and permission →"}
          </Link>
        </div>
      ) : null}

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
  mode: Mode;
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
  landlineNumbers,
}: {
  items: WhatsappQueueItem[];
  messagedToday: number;
  dailySuggestion: number;
  unreachableNumbers: number;
  landlineNumbers: number;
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
  const ready = items.filter((item) => !item.stage || item.stage === "opened");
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
          <h2>Nobody to message yet</h2>
          <p>
            Leads appear here when a listing has a phone number and can’t be emailed yet.
            Run a search on <Link href="/search">Find leads</Link>.
          </p>
        </section>
      ) : null}

      <Section
        title="Replied"
        hint="Make the sample you offered and send it here in the chat. If they prefer email, add their address and permission on the lead."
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
        hint="Edit the text if you like, then open WhatsApp and send it yourself. Afterwards, confirm it went through. If the number isn’t on WhatsApp, mark it or send an SMS instead."
        items={ready}
        mode="new"
      />
      <Section
        title="Waiting for a reply"
        hint="Record their answer when they reply."
        items={waiting}
        mode="waiting"
      />

      {landlineNumbers ? (
        <p className="whatsapp-meta">
          {landlineNumbers} business{landlineNumbers === 1 ? "" : "es"} on this page only
          list{landlineNumbers === 1 ? "s" : ""} a landline, which is rarely on WhatsApp,
          so {landlineNumbers === 1 ? "it is" : "they are"} hidden here.
        </p>
      ) : null}
      {unreachableNumbers ? (
        <p className="whatsapp-meta">
          {unreachableNumbers} lead{unreachableNumbers === 1 ? "" : "s"} could not be
          converted to an international number (unknown country). Add the country code to
          the phone on the lead to include {unreachableNumbers === 1 ? "it" : "them"}.
        </p>
      ) : null}
    </>
  );
}
