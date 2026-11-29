"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  EMAIL_STATUS_LABELS,
  EMAIL_TYPES,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
} from "@/lib/leads/constants";
import type { LeadDTO } from "@/lib/leads/serialize";

type LeadFormValues = {
  companyName: string;
  website: string;
  contactName: string;
  contactRole: string;
  email: string;
  emailSourceUrl: string;
  emailType: string;
  niche: string;
  address: string;
  city: string;
  country: string;
  phone: string;
  status: string;
  nextActionAt: string;
  notes: string;
};

function getInitialValues(lead?: LeadDTO): LeadFormValues {
  return {
    companyName: lead?.companyName ?? "",
    website: lead?.website ?? "",
    contactName: lead?.contactName ?? "",
    contactRole: lead?.contactRole ?? "",
    email: lead?.email ?? "",
    emailSourceUrl: lead?.emailSourceUrl ?? "",
    emailType: lead?.emailType ?? "",
    niche: lead?.niche ?? "",
    address: lead?.address ?? "",
    city: lead?.city ?? "",
    country: lead?.country ?? "",
    phone: lead?.phone ?? "",
    status: lead?.status ?? "new",
    nextActionAt: lead?.nextActionAt?.slice(0, 10) ?? "",
    notes: lead?.notes ?? "",
  };
}

type ApiResponse = { lead?: LeadDTO; error?: string };

export function LeadForm({ lead }: { lead?: LeadDTO }) {
  const router = useRouter();
  const { confirm, dialog: confirmationDialog } = useConfirmationDialog();
  const [values, setValues] = useState(() => getInitialValues(lead));
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  function updateField(field: keyof LeadFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSaving(true);

    try {
      const response = await fetch(lead ? `/api/leads/${lead._id}` : "/api/leads", {
        method: lead ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = (await response.json()) as ApiResponse;

      if (!response.ok || !result.lead) {
        setError(result.error ?? "The lead could not be saved.");
        return;
      }

      router.push(`/leads/${result.lead._id}`);
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!lead) return;
    const confirmed = await confirm({
      eyebrow: "LEAD RECORD",
      title: `Delete ${lead.companyName}?`,
      description:
        "This permanently removes the lead and its saved details from your workspace.",
      confirmLabel: "Delete lead",
      tone: "danger",
    });
    if (!confirmed) return;

    setError("");
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/leads/${lead._id}`, { method: "DELETE" });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "The lead could not be deleted.");
        return;
      }
      router.push("/leads");
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <form className="lead-form" onSubmit={handleSubmit}>
        <div className="lead-form-section">
          <div className="lead-form-section-heading">
            <span>01</span>
            <div>
              <h2>Business details</h2>
              <p>Start with the public details you already know.</p>
            </div>
          </div>

          <div className="lead-form-grid">
            <label className="form-field field-wide">
              <span>
                Company name <i>*</i>
              </span>
              <input
                value={values.companyName}
                onChange={(event) => updateField("companyName", event.target.value)}
                autoComplete="organization"
                maxLength={160}
                required
                placeholder="e.g. Northstar Logistics"
              />
            </label>
            <label className="form-field field-wide">
              <span>Website</span>
              <input
                value={values.website}
                onChange={(event) => updateField("website", event.target.value)}
                type="url"
                inputMode="url"
                autoComplete="url"
                maxLength={2048}
                placeholder="https://example.com"
              />
              <small>
                Use the business’s public website. We’ll use its domain to avoid
                duplicates.
              </small>
            </label>
            <label className="form-field">
              <span>Niche</span>
              <input
                value={values.niche}
                onChange={(event) => updateField("niche", event.target.value)}
                maxLength={120}
                placeholder="e.g. Logistics"
              />
            </label>
            <label className="form-field">
              <span>Phone</span>
              <input
                value={values.phone}
                onChange={(event) => updateField("phone", event.target.value)}
                type="tel"
                autoComplete="tel"
                maxLength={60}
                placeholder="Business phone"
              />
            </label>
            <label className="form-field field-wide">
              <span>Street address</span>
              <input
                value={values.address}
                onChange={(event) => updateField("address", event.target.value)}
                autoComplete="street-address"
                maxLength={240}
                placeholder="Business address"
              />
            </label>
            <label className="form-field">
              <span>City or region</span>
              <input
                value={values.city}
                onChange={(event) => updateField("city", event.target.value)}
                autoComplete="address-level2"
                maxLength={120}
                placeholder="City"
              />
            </label>
            <label className="form-field">
              <span>Country</span>
              <input
                value={values.country}
                onChange={(event) => updateField("country", event.target.value)}
                autoComplete="country-name"
                maxLength={120}
                placeholder="Country"
              />
            </label>
          </div>
        </div>

        <div className="lead-form-section">
          <div className="lead-form-section-heading">
            <span>02</span>
            <div>
              <h2>Business contact</h2>
              <p>Only enter contact details published for the business.</p>
            </div>
          </div>

          <div className="lead-form-grid">
            <label className="form-field">
              <span>Contact name</span>
              <input
                value={values.contactName}
                onChange={(event) => updateField("contactName", event.target.value)}
                autoComplete="name"
                maxLength={120}
                placeholder="Owner or contact"
              />
            </label>
            <label className="form-field">
              <span>Contact role</span>
              <input
                value={values.contactRole}
                onChange={(event) => updateField("contactRole", event.target.value)}
                maxLength={120}
                placeholder="e.g. Founder"
              />
            </label>
            <label className="form-field field-wide">
              <span>Business email</span>
              <input
                value={values.email}
                onChange={(event) => updateField("email", event.target.value)}
                type="text"
                inputMode="email"
                autoComplete="email"
                maxLength={254}
                placeholder="hello@example.com"
              />
              <small>
                New addresses are saved as unverified and cannot be emailed yet.
              </small>
            </label>
            <label className="form-field field-wide">
              <span>Public page where this email appears</span>
              <input
                value={values.emailSourceUrl}
                onChange={(event) => updateField("emailSourceUrl", event.target.value)}
                type="url"
                inputMode="url"
                autoComplete="url"
                maxLength={2048}
                placeholder="https://example.com/contact"
              />
              <small>
                Keep this source with the address. A public source is required before a
                draft can be created.
              </small>
            </label>
            <label className="form-field">
              <span>Email type</span>
              <select
                value={values.emailType}
                onChange={(event) => updateField("emailType", event.target.value)}
              >
                <option value="">Not classified</option>
                {EMAIL_TYPES.map((type) => (
                  <option value={type} key={type}>
                    {type === "generic" ? "Generic business inbox" : "Named contact"}
                  </option>
                ))}
              </select>
            </label>
            {lead ? (
              <label className="form-field">
                <span>Lead status</span>
                <select
                  value={values.status}
                  onChange={(event) => updateField("status", event.target.value)}
                >
                  {LEAD_STATUSES.map((status) => (
                    <option value={status} key={status}>
                      {LEAD_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="form-field field-wide">
              <span>Next action date</span>
              <input
                type="date"
                value={values.nextActionAt}
                onChange={(event) => updateField("nextActionAt", event.target.value)}
              />
              <small>Set a reminder date for your next manual step.</small>
            </label>
            <label className="form-field field-wide">
              <span>Notes</span>
              <textarea
                value={values.notes}
                onChange={(event) => updateField("notes", event.target.value)}
                maxLength={4000}
                rows={4}
                placeholder="What should you remember about this business?"
              />
            </label>
          </div>
        </div>

        {error ? (
          <p className="form-error" role="alert">
            <span aria-hidden="true">!</span>
            {error}
          </p>
        ) : null}

        <div className="lead-form-actions">
          <button
            className="button-primary"
            type="submit"
            disabled={isSaving || isDeleting}
          >
            {isSaving ? "Saving…" : lead ? "Save changes" : "Save lead"}
            {!isSaving ? <span aria-hidden="true">→</span> : null}
          </button>
          <button
            className="button-quiet"
            type="button"
            onClick={() => {
              if (lead) {
                setValues(getInitialValues(lead));
                setError("");
              } else {
                router.push("/leads");
              }
            }}
            disabled={isSaving || isDeleting}
          >
            Cancel
          </button>
          {lead ? (
            <button
              className="button-delete"
              type="button"
              onClick={handleDelete}
              disabled={isSaving || isDeleting}
            >
              {isDeleting ? "Deleting…" : "Delete lead"}
            </button>
          ) : null}
        </div>

        {lead?.email ? (
          <p className="email-verification-note">
            Current email status: {EMAIL_STATUS_LABELS[lead.emailStatus]}.
            {lead.emailStatus !== "valid"
              ? " This lead cannot be sent email until the address is verified."
              : ""}
          </p>
        ) : null}
      </form>
      {confirmationDialog}
    </>
  );
}
