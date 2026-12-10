"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  hasContactPermission,
  PERMISSION_BASES,
  PERMISSION_BASIS_LABELS,
  type PermissionBasis,
} from "@/lib/compliance/permission";
import type { LeadDTO } from "@/lib/leads/serialize";
import { permissionEvidenceFromWhatsapp } from "@/lib/whatsapp/outreach";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

export function LeadPermission({ lead }: { lead: LeadDTO }) {
  const router = useRouter();
  const agreedOnWhatsapp = lead.whatsappOutreach?.stage === "agreed";
  const [basis, setBasis] = useState<PermissionBasis | "">(
    agreedOnWhatsapp ? "consent" : "",
  );
  const [evidence, setEvidence] = useState(
    agreedOnWhatsapp ? permissionEvidenceFromWhatsapp(lead.whatsappOutreach) : "",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  if (!lead.email) return null;

  const permission = lead.contactPermission;
  const current = hasContactPermission(lead);
  const stale = Boolean(permission) && !current;

  async function submit(method: "POST" | "DELETE") {
    setIsSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/leads/${lead._id}/permission`, {
        method,
        headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
        body: method === "POST" ? JSON.stringify({ basis, evidence }) : undefined,
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Permission could not be updated.");
        return;
      }
      setBasis("");
      setEvidence("");
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="lead-compliance-card">
      <div className="lead-compliance-heading">
        <div>
          <p className="eyebrow">PERMISSION TO CONTACT</p>
          <h2>{current ? "Permission recorded" : "No permission recorded"}</h2>
        </div>
        <span className={`email-status-pill email-pill-${current ? "valid" : "risky"}`}>
          {current ? "Recorded" : "Required"}
        </span>
      </div>

      {current && permission ? (
        <>
          <p>
            <strong>{PERMISSION_BASIS_LABELS[permission.basis]}</strong> — recorded{" "}
            {formatDate(permission.recordedAt)} for {permission.email}.
          </p>
          <p>{permission.evidence}</p>
          <div className="lead-compliance-actions">
            <button
              className="button-quiet"
              type="button"
              disabled={isSaving}
              onClick={() => void submit("DELETE")}
            >
              {isSaving ? "Removing…" : "Remove permission"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            A published address or a passed email check is not permission to send
            marketing. Drafts can be prepared, but approval and sending stay blocked until
            you record how this business agreed to hear from you.
            {lead.phone ? (
              <>
                {" "}
                They list a phone number, so you can{" "}
                <Link href="/whatsapp">ask them on WhatsApp first →</Link>
              </>
            ) : null}
          </p>
          {stale ? (
            <p className="form-error" role="status">
              Earlier permission was recorded for {permission?.email}, not the current
              address, so it no longer applies.
            </p>
          ) : null}
          <form
            className="lead-permission-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submit("POST");
            }}
          >
            <label className="form-field">
              <span>How was permission given?</span>
              <select
                value={basis}
                required
                onChange={(event) => setBasis(event.target.value as PermissionBasis)}
              >
                <option value="" disabled>
                  Choose one
                </option>
                {PERMISSION_BASES.map((item) => (
                  <option value={item} key={item}>
                    {PERMISSION_BASIS_LABELS[item]}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>Evidence</span>
              <textarea
                value={evidence}
                required
                minLength={10}
                maxLength={500}
                rows={3}
                placeholder="e.g. Replied to my WhatsApp message on 2 Dec 2026 asking for a proposal by email."
                onChange={(event) => setEvidence(event.target.value)}
              />
              <small>
                Where and when they agreed, so you can show it later if asked.
              </small>
            </label>
            <div className="lead-compliance-actions">
              <button className="button-primary" type="submit" disabled={isSaving}>
                {isSaving ? "Saving…" : "Record permission"}
              </button>
            </div>
          </form>
        </>
      )}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
