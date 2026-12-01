"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  type LeadStatus,
} from "@/lib/leads/constants";
import {
  CONTACT_FILTERS,
  CONTACT_FILTER_LABELS,
  type ContactFilter,
} from "@/lib/leads/readiness";

type ImportSummary = {
  imported: number;
  duplicates: number;
  invalidRows: number;
  totalRows: number;
  errors: { rowNumber: number; message: string }[];
  errorsTruncated: boolean;
};

export function LeadToolbar({
  query,
  status,
  contact,
}: {
  query: string;
  status: LeadStatus | "";
  contact: ContactFilter | "";
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  async function importFile(file: File, input: HTMLInputElement) {
    setImportError("");
    setSummary(null);
    if (file.size > 1_000_000) {
      setImportError("Choose a CSV file smaller than 1 MB.");
      input.value = "";
      return;
    }

    setIsImporting(true);
    try {
      const csvText = await file.text();
      const response = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });
      const result = (await response.json()) as ImportSummary & { error?: string };
      if (!response.ok) {
        setImportError(result.error ?? "The CSV could not be imported.");
        return;
      }
      setSummary(result);
      router.refresh();
    } catch {
      setImportError("Could not reach the app. Check your connection and try again.");
    } finally {
      input.value = "";
      setIsImporting(false);
    }
  }

  return (
    <>
      <div className="leads-toolbar">
        <form className="lead-filter-form" action="/leads" method="get">
          <label className="search-field">
            <span className="search-symbol" aria-hidden="true">
              ⌕
            </span>
            <input
              type="search"
              name="q"
              defaultValue={query}
              maxLength={100}
              placeholder="Search companies, contacts, cities…"
              aria-label="Search leads"
            />
          </label>
          <label className="status-filter">
            <span className="visually-hidden">Filter by status</span>
            <select name="status" defaultValue={status}>
              <option value="">All statuses</option>
              {LEAD_STATUSES.map((item) => (
                <option value={item} key={item}>
                  {LEAD_STATUS_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label className="status-filter">
            <span className="visually-hidden">Filter by contact readiness</span>
            <select name="contact" defaultValue={contact}>
              <option value="">Any contact info</option>
              {CONTACT_FILTERS.map((item) => (
                <option value={item} key={item}>
                  {CONTACT_FILTER_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <button className="button-filter" type="submit">
            Filter
          </button>
          {query || status || contact ? (
            <Link className="clear-filters" href="/leads">
              Clear
            </Link>
          ) : null}
        </form>

        <div className="lead-toolbar-actions">
          <input
            ref={fileInput}
            id="lead-csv-file"
            className="visually-hidden"
            type="file"
            accept=".csv,text/csv"
            aria-label="Choose a CSV file to import"
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (file) void importFile(file, input);
            }}
          />
          <button
            className="button-secondary"
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={isImporting}
          >
            <span aria-hidden="true">{isImporting ? "◌" : "↥"}</span>
            {isImporting ? "Importing…" : "Import CSV"}
          </button>
          <Link className="button-primary" href="/leads/new">
            <span aria-hidden="true">＋</span> Add a lead
          </Link>
        </div>
      </div>

      <p className="csv-format-note">
        CSV columns: company, website, email, contact name, niche, city, country, notes.
      </p>

      {importError ? (
        <p className="import-feedback import-feedback-error" role="alert">
          {importError}
        </p>
      ) : null}
      {summary ? (
        <div className="import-feedback" role="status" aria-live="polite">
          <p>
            Imported <strong>{summary.imported}</strong> of {summary.totalRows} rows.
            {summary.duplicates > 0
              ? ` Skipped ${summary.duplicates} duplicate${summary.duplicates === 1 ? "" : "s"}.`
              : ""}
            {summary.invalidRows > 0
              ? ` ${summary.invalidRows} row${summary.invalidRows === 1 ? "" : "s"} need attention.`
              : ""}
          </p>
          {summary.errors.length > 0 ? (
            <ul>
              {summary.errors.slice(0, 4).map((issue) => (
                <li key={`${issue.rowNumber}-${issue.message}`}>
                  Row {issue.rowNumber}: {issue.message}
                </li>
              ))}
              {summary.errorsTruncated ? <li>More row issues were omitted.</li> : null}
            </ul>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
