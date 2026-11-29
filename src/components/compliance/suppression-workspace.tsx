"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useConfirmationDialog } from "@/components/ui/confirmation-dialog";

type SuppressionItem = {
  _id: string;
  type: "email" | "domain";
  value: string;
  reason: "manual" | "opt_out" | "bounce" | "complaint";
  addedAt: string;
};

const reasonLabels: Record<SuppressionItem["reason"], string> = {
  manual: "Added by you",
  opt_out: "Opted out",
  bounce: "Bounced",
  complaint: "Complaint",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function SuppressionWorkspace({
  initialItems,
}: {
  initialItems: SuppressionItem[];
}) {
  const router = useRouter();
  const { confirm, dialog: confirmationDialog } = useConfirmationDialog();
  const [items, setItems] = useState(initialItems);
  const [type, setType] = useState<"email" | "domain">("email");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [removingId, setRemovingId] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const response = await fetch("/api/suppressions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, value, reason: "manual" }),
      });
      const result = (await response.json()) as {
        suppression?: SuppressionItem;
        error?: string;
      };
      if (!response.ok || !result.suppression) {
        setError(result.error ?? "The suppression could not be saved.");
        return;
      }
      setItems((current) => [
        result.suppression!,
        ...current.filter((item) => item._id !== result.suppression!._id),
      ]);
      setValue("");
      setNotice("Added to the global suppression list.");
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function removeItem(item: SuppressionItem) {
    const confirmed = await confirm({
      eyebrow: "DO NOT CONTACT",
      title: "Remove this suppression?",
      description: `${item.value} may be eligible for verification and outreach again if the other checks pass.`,
      confirmLabel: "Remove suppression",
      tone: "danger",
    });
    if (!confirmed) return;

    setError("");
    setNotice("");
    setRemovingId(item._id);
    try {
      const response = await fetch(`/api/suppressions/${item._id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "The suppression could not be removed.");
        return;
      }
      setItems((current) => current.filter((entry) => entry._id !== item._id));
      setNotice("Suppression removed after confirmation.");
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setRemovingId("");
    }
  }

  return (
    <>
      <div className="suppression-workspace">
        <section className="suppression-intro-card">
          <div>
            <p className="eyebrow">GLOBAL CONTACT SAFETY</p>
            <h2>Keep opt-outs and do-not-contact records in one place.</h2>
            <p>
              Suppressed addresses are blocked from verification. The shared check is
              ready for the draft and send flows in later phases.
            </p>
          </div>
          <span className="suppression-shield" aria-hidden="true">
            ◈
          </span>
        </section>

        <section className="suppression-panel">
          <div className="suppression-panel-heading">
            <div>
              <p className="eyebrow">ADD A RECORD</p>
              <h2>Suppress an email or domain</h2>
            </div>
            <span>{items.length} saved</span>
          </div>
          <form className="suppression-form" onSubmit={handleSubmit}>
            <label className="form-field">
              <span>Record type</span>
              <select
                value={type}
                onChange={(event) => setType(event.target.value as "email" | "domain")}
              >
                <option value="email">Email address</option>
                <option value="domain">Business domain</option>
              </select>
            </label>
            <label className="form-field suppression-value-field">
              <span>{type === "email" ? "Email address" : "Domain"}</span>
              <input
                type={type === "email" ? "email" : "text"}
                inputMode={type === "email" ? "email" : "url"}
                autoComplete="off"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                maxLength={254}
                required
                placeholder={type === "email" ? "hello@example.com" : "example.com"}
              />
            </label>
            <button className="button-primary" type="submit" disabled={isSaving}>
              {isSaving ? "Adding…" : "Add to suppression"}
            </button>
          </form>
          <p className="suppression-form-note">
            Removing a record requires confirmation. An opt-out link automatically adds
            the email and, when known, the business domain.
          </p>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="form-success" role="status">
              {notice}
            </p>
          ) : null}
        </section>

        <section className="suppression-list-panel">
          <div className="suppression-list-heading">
            <div>
              <p className="eyebrow">DO NOT CONTACT</p>
              <h2>Suppression list</h2>
            </div>
            <span>Opt-outs and do-not-contact records</span>
          </div>
          {items.length ? (
            <div className="suppression-table-wrap">
              <table className="suppression-table">
                <thead>
                  <tr>
                    <th scope="col">Record</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Added</th>
                    <th scope="col">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item._id}>
                      <td>
                        <span className={`suppression-kind kind-${item.type}`}>
                          {item.type}
                        </span>
                        <strong>{item.value}</strong>
                      </td>
                      <td>{reasonLabels[item.reason]}</td>
                      <td>{formatDate(item.addedAt)}</td>
                      <td>
                        <button
                          className="suppression-remove-button"
                          type="button"
                          disabled={removingId === item._id}
                          onClick={() => void removeItem(item)}
                        >
                          {removingId === item._id ? "Removing…" : "Remove"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="suppression-empty-state">
              <span aria-hidden="true">✓</span>
              <h3>No suppressed contacts yet</h3>
              <p>Public opt-outs and do-not-contact records will appear here.</p>
            </div>
          )}
        </section>
      </div>
      {confirmationDialog}
    </>
  );
}
