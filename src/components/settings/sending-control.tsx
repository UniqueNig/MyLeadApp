"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { useConfirmationDialog } from "@/components/ui/confirmation-dialog";

type StatusResponse = {
  state?: {
    paused: boolean;
    pauseReason?: string;
    lastSentAt?: string;
    lastError?: string;
  };
  configuration?: Record<string, boolean>;
  ready?: boolean;
  error?: string;
};

const configurationLabels: Record<string, string> = {
  apiKey: "Resend API key",
  senderAddress: "verified sender address",
  webhookSecret: "Resend webhook signing secret",
  publicAppUrl: "public HTTPS app URL",
  replyTo: "reply-to inbox",
  cronSecret: "scheduler secret",
  senderProfile: "complete sender profile and postal address",
};

async function fetchSendingStatus(): Promise<
  { status: StatusResponse; error?: undefined } | { status?: undefined; error: string }
> {
  try {
    const response = await fetch("/api/sending/state", { cache: "no-store" });
    const result = (await response.json()) as StatusResponse;
    if (!response.ok) return { error: result.error || "Sending status is unavailable." };
    return { status: result };
  } catch (reason) {
    return {
      error: reason instanceof Error ? reason.message : "Sending status is unavailable.",
    };
  }
}

export function SendingControl() {
  const router = useRouter();
  const { confirm, dialog: confirmationDialog } = useConfirmationDialog();
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function show(result: Awaited<ReturnType<typeof fetchSendingStatus>>) {
    if (result.status) setStatus(result.status);
    else setError(result.error);
  }

  async function refresh() {
    show(await fetchSendingStatus());
  }

  useEffect(() => {
    let active = true;
    void fetchSendingStatus().then((result) => {
      if (active) show(result);
    });
    return () => {
      active = false;
    };
  }, []);

  async function updatePaused(paused: boolean) {
    if (!paused && status?.state?.paused) {
      const approved = await confirm({
        eyebrow: "SENDING CONTROL",
        title: "Resume automated sending?",
        description:
          "Review the pause reason first. The scheduler will send only drafts you have approved, and will continue to honor your daily cap and send window.",
        confirmLabel: "Resume sending",
        tone: "accent",
      });
      if (!approved) return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/sending/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paused, confirmResume: !paused }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok)
        throw new Error(result.error || "Sending status could not be changed.");
      await refresh();
      router.refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Sending status could not be changed.",
      );
    } finally {
      setBusy(false);
    }
  }

  const missing = Object.entries(status?.configuration ?? {})
    .filter(([, configured]) => !configured)
    .map(([key]) => configurationLabels[key] ?? key);

  return (
    <>
      <section className="sender-profile-section sending-control">
        <div className="sender-profile-section-heading">
          <span>04</span>
          <div>
            <p className="eyebrow">AUTOMATED SENDING</p>
            <h2>{status?.state?.paused ? "Sending is paused" : "Sending status"}</h2>
            <p>
              The scheduler sends only drafts you approved. It checks suppression, the
              daily cap, the warm-up limit, and the weekday send window before every
              email.
            </p>
            <p>
              To activate it, your host must call <code>POST /api/cron/send</code> every
              minute with the protected scheduler secret. A configured secret by itself
              does not start a job.
            </p>
          </div>
        </div>
        <div className="sending-control-status">
          <span
            className={
              status?.ready && !status.state?.paused
                ? "status-dot status-dot-ready"
                : "status-dot"
            }
          />
          <strong>
            {status?.state?.paused
              ? `Paused${status.state.pauseReason ? ` · ${status.state.pauseReason.replace(/_/g, " ")}` : ""}`
              : status?.ready
                ? "Ready when scheduled"
                : "Not ready to send"}
          </strong>
        </div>
        {missing.length ? (
          <p className="sending-control-note">Still needed: {missing.join(", ")}.</p>
        ) : null}
        {status?.state?.lastError ? (
          <p className="sending-control-note">Last issue: {status.state.lastError}</p>
        ) : null}
        <div className="sender-profile-actions">
          {status?.state?.paused ? (
            <button
              className="button-primary"
              type="button"
              onClick={() => void updatePaused(false)}
              disabled={busy}
            >
              {busy ? "Updating…" : "Resume sending"}
            </button>
          ) : (
            <button
              className="button-secondary"
              type="button"
              onClick={() => void updatePaused(true)}
              disabled={busy}
            >
              {busy ? "Updating…" : "Pause sending"}
            </button>
          )}
        </div>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
      {confirmationDialog}
    </>
  );
}
