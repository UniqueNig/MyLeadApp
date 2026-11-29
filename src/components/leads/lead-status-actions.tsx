"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type LeadStatusAction = "replied" | "interested" | "not_interested";

const ACTIONS: { status: LeadStatusAction; label: string }[] = [
  { status: "replied", label: "Mark replied" },
  { status: "interested", label: "Interested" },
  { status: "not_interested", label: "Not interested" },
];

export function LeadStatusActions({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function updateStatus(status: LeadStatusAction) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/leads/${leadId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "The status could not be updated.");
        return;
      }
      setMessage("Status updated. Follow-ups for this lead are stopped.");
      router.refresh();
    } catch {
      setError("Could not reach the app. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="lead-status-actions" aria-label="Quick lead status">
      <p className="eyebrow">CONVERSATION STATUS</p>
      <div className="lead-status-action-buttons">
        {ACTIONS.map((action) => (
          <button
            className={
              action.status === "not_interested" ? "button-text" : "button-secondary"
            }
            type="button"
            key={action.status}
            disabled={busy}
            onClick={() => void updateStatus(action.status)}
          >
            {busy ? "Saving…" : action.label}
          </button>
        ))}
      </div>
      {message ? (
        <p className="form-success" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
