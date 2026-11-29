"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { LeadDTO } from "@/lib/leads/serialize";

export function LeadEnrichment({ lead }: { lead: LeadDTO }) {
  const router = useRouter();
  const [isEnriching, setIsEnriching] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function enrich() {
    setIsEnriching(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/leads/${lead._id}/enrich`, { method: "POST" });
      const result = (await response.json()) as { lead?: LeadDTO; error?: string };
      if (!response.ok || !result.lead) {
        setError(result.error ?? "This lead could not be enriched.");
        return;
      }
      const details = [
        result.lead.email && !lead.email ? "a public email" : "",
        result.lead.contactName && !lead.contactName ? "a named contact" : "",
        `${result.lead.needSignals.length} need signals`,
      ].filter(Boolean);
      setNotice(`Research saved: ${details.join(", ")}.`);
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsEnriching(false);
    }
  }

  return (
    <div className="lead-enrichment-action">
      <div>
        <strong>
          {lead.enrichedAt ? "Website research is saved" : "Website research is ready"}
        </strong>
        <p>
          We inspect the business’s public pages, respect robots.txt, and save only a
          short text snapshot.
        </p>
      </div>
      <button
        className="button-secondary"
        type="button"
        onClick={() => void enrich()}
        disabled={isEnriching}
      >
        {isEnriching
          ? "Researching…"
          : lead.enrichedAt
            ? "Refresh research"
            : "Enrich this lead"}
      </button>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="discovery-inline-notice" role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
