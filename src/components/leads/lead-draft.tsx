"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";

import type { EmailDraftDTO } from "@/lib/drafts/serialize";

type ApiResponse = {
  draft?: EmailDraftDTO;
  alreadyExists?: boolean;
  error?: string;
};

export function LeadDraft({
  leadId,
  initialDraft,
}: {
  leadId: string;
  initialDraft: EmailDraftDTO | null;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(initialDraft);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  async function generateDraft() {
    setIsGenerating(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/leads/${leadId}/draft`, { method: "POST" });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok || !result.draft) {
        setError(result.error ?? "The draft could not be created.");
        return;
      }
      setDraft(result.draft);
      setNotice(
        result.alreadyExists
          ? "The existing draft is ready in your approval queue."
          : "Draft saved to your approval queue.",
      );
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <section className="lead-draft-card">
      <div className="lead-draft-heading">
        <div>
          <p className="eyebrow">PERSONALIZED INTRODUCTION</p>
          <h2>{draft ? "Draft ready for review" : "Create an introduction"}</h2>
        </div>
        {draft ? (
          <span className="draft-state-pill">
            {draft.status === "approved" ? "Approved · not sent" : "Pending approval"}
          </span>
        ) : null}
      </div>
      <p className="lead-draft-explainer">
        Drafts use the public email source, verified address, lead score, niche pitch
        angles, and your sender profile. Nothing is sent here.
      </p>

      {draft ? (
        <div className="lead-draft-preview">
          <div className="draft-subject-row">
            <span>SUBJECT</span>
            <strong>{draft.subject}</strong>
          </div>
          <pre>{draft.body}</pre>
          <div className="draft-personalization-note">
            <span>PERSONALIZATION NOTE</span>
            <p>{draft.personalizationNote}</p>
          </div>
          <small className="draft-provider-label">Generated with {draft.model}</small>
          {draft.status === "pending" ? (
            <Link className="draft-queue-link" href="/queue">
              Review in approval queue <span aria-hidden="true">→</span>
            </Link>
          ) : null}
        </div>
      ) : (
        <button
          className="button-primary"
          type="button"
          onClick={() => void generateDraft()}
          disabled={isGenerating}
        >
          {isGenerating ? "Writing draft…" : "Generate personalized draft"}
          {!isGenerating ? <span aria-hidden="true">→</span> : null}
        </button>
      )}

      {notice ? (
        <p className="form-success" role="status">
          {notice}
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
