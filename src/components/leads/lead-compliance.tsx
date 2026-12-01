"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { EMAIL_STATUS_LABELS } from "@/lib/leads/constants";
import type { LeadDTO } from "@/lib/leads/serialize";

type ComplianceResponse = {
  emailStatus?: LeadDTO["emailStatus"];
  message?: string;
  url?: string;
  error?: string;
};

export function LeadCompliance({ lead }: { lead: LeadDTO }) {
  const router = useRouter();
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [unsubscribeUrl, setUnsubscribeUrl] = useState("");
  const [copied, setCopied] = useState(false);

  async function verifyEmail() {
    setIsVerifying(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/leads/${lead._id}/verify`, { method: "POST" });
      const result = (await response.json()) as ComplianceResponse;
      if (!response.ok) {
        setError(result.error ?? "The email could not be checked.");
        return;
      }
      setMessage(result.message ?? "Email checks are complete.");
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsVerifying(false);
    }
  }

  async function createUnsubscribeLink() {
    setIsCreatingLink(true);
    setError("");
    setMessage("");
    setCopied(false);
    try {
      const response = await fetch(`/api/leads/${lead._id}/unsubscribe-token`, {
        method: "POST",
      });
      const result = (await response.json()) as ComplianceResponse;
      if (!response.ok || !result.url) {
        setError(result.error ?? "The opt-out link could not be created.");
        return;
      }
      setUnsubscribeUrl(result.url);
      setMessage(
        "One-click opt-out link created. Opening it records the opt-out immediately.",
      );
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsCreatingLink(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(unsubscribeUrl);
      setCopied(true);
    } catch {
      setError("Copy was blocked by the browser. Select and copy the link below.");
    }
  }

  if (!lead.email) {
    return (
      <section className="lead-compliance-card">
        <div>
          <p className="eyebrow">EMAIL CHECKS</p>
          <h2>No public email found yet</h2>
          <p>
            Only an address published for this business can be checked. Fieldnote will
            not guess an email address.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="lead-compliance-card">
      <div className="lead-compliance-heading">
        <div>
          <p className="eyebrow">EMAIL CHECKS</p>
          <h2>Review this address</h2>
        </div>
        <span className={`email-status-pill email-pill-${lead.emailStatus}`}>
          {EMAIL_STATUS_LABELS[lead.emailStatus]}
        </span>
      </div>
      <p>
        Checks cover address format, domain mail routing, known disposable domains, and
        the suppression list. They do not confirm that a specific mailbox exists.
      </p>
      <div className="lead-compliance-actions">
        <button
          className="button-primary"
          type="button"
          disabled={isVerifying || isCreatingLink}
          onClick={() => void verifyEmail()}
        >
          {isVerifying ? "Checking…" : "Verify email"}
        </button>
        <button
          className="button-quiet"
          type="button"
          disabled={isCreatingLink || isVerifying}
          onClick={() => void createUnsubscribeLink()}
        >
          {isCreatingLink ? "Creating link…" : "Create opt-out link"}
        </button>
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
      {unsubscribeUrl ? (
        <div className="unsubscribe-link-preview">
          <a href={unsubscribeUrl} target="_blank" rel="noreferrer">
            {unsubscribeUrl}
          </a>
          <button className="button-quiet" type="button" onClick={() => void copyLink()}>
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
