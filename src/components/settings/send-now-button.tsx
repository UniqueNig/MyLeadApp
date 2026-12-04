"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type SendingResult =
  | { status: "sent"; sentEmailId: string }
  | { status: "idle"; reason: string; nextWindowAt?: string; nextTimeZone?: string }
  | { status: "already_running" }
  | { status: "paused"; reason?: string }
  | { status: "configuration_missing"; missing: string[] }
  | { status: "retry_scheduled"; nextAttemptAt: string }
  | { status: "failed"; reason: string };

const IDLE_REASONS: Record<string, string> = {
  outside_send_window:
    "None of your approved emails are inside sending hours for their recipients right now. Each email waits for a weekday morning in the recipient’s own time zone.",
  spacing_delay:
    "Emails are spaced out to protect your sender reputation. Try again in a few minutes.",
  daily_cap: "Today’s sending limit has been reached. The rest will go tomorrow.",
  no_approved_drafts: "There are no approved emails waiting.",
  draft_already_processed: "That email was already handled. Refresh the page.",
  draft_already_claimed: "Another send attempt is handling it. Refresh in a moment.",
  retry_claimed_elsewhere: "Another send attempt is handling it. Refresh in a moment.",
};

function nextWindowText(at: string, timeZone?: string) {
  const when = new Date(at);
  const yours = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(when);
  const theirs = timeZone
    ? new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        hour: "numeric",
        minute: "2-digit",
        timeZone,
      }).format(when)
    : "";
  const place = timeZone?.split("/").pop()?.replace(/_/g, " ");
  return `Your approved emails are waiting for business hours where each recipient is. The next one can go ${yours} your time${theirs && place ? ` (${theirs} in ${place})` : ""}. It will send automatically; no need to click again.`;
}

function describe(result: SendingResult): {
  tone: "ok" | "info" | "error";
  text: string;
} {
  switch (result.status) {
    case "sent":
      return { tone: "ok", text: "Sent one approved email. It now appears below." };
    case "idle":
      if (result.reason === "outside_send_window" && result.nextWindowAt) {
        return {
          tone: "info",
          text: nextWindowText(result.nextWindowAt, result.nextTimeZone),
        };
      }
      return {
        tone: "info",
        text: IDLE_REASONS[result.reason] ?? `Nothing sent (${result.reason}).`,
      };
    case "already_running":
      return {
        tone: "info",
        text: "A send attempt is already running. Refresh in a moment.",
      };
    case "paused":
      return {
        tone: "error",
        text: "Sending is paused. Resume it in Settings after reviewing why.",
      };
    case "configuration_missing":
      return {
        tone: "error",
        text: `Sending isn’t set up yet. Missing on the server: ${result.missing.join(", ")}.`,
      };
    case "retry_scheduled":
      return {
        tone: "info",
        text: "The email provider didn’t accept it this time; Fieldnote will retry automatically.",
      };
    case "failed":
      return { tone: "error", text: `Not sent: ${result.reason}` };
  }
}

export function SendNowButton({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [isRunning, setIsRunning] = useState(false);
  const [outcome, setOutcome] = useState<{ tone: string; text: string } | null>(null);

  async function run() {
    setIsRunning(true);
    setOutcome(null);
    try {
      const response = await fetch("/api/sending/run", { method: "POST" });
      const body = (await response.json()) as { result?: SendingResult; error?: string };
      if (!response.ok || !body.result) {
        setOutcome({
          tone: "error",
          text: body.error ?? "The send attempt could not run.",
        });
        return;
      }
      setOutcome(describe(body.result));
      router.refresh();
    } catch {
      setOutcome({
        tone: "error",
        text: "Could not reach the app. Check your connection and try again.",
      });
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <div className="send-now">
      <button
        className="button-primary"
        type="button"
        disabled={disabled || isRunning}
        onClick={() => void run()}
      >
        {isRunning ? "Sending…" : "Send next approved email now"}
      </button>
      {outcome ? (
        <p
          className={outcome.tone === "error" ? "form-error" : "form-success"}
          role="status"
        >
          {outcome.text}
        </p>
      ) : (
        <p>Sends at most one email, following all your sending rules.</p>
      )}
    </div>
  );
}
