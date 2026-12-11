"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  OUTREACH_BASES,
  OUTREACH_BASIS_LABELS,
  type OutreachBasis,
} from "@/lib/compliance/permission";
import { WORLD_CITY_COUNT, WORLD_COUNTRY_COUNT } from "@/lib/discovery/world-places";
import { formatProjects, parseProjects } from "@/lib/drafts/proof";

export type SenderProfileValues = {
  senderName: string;
  senderRole: string;
  senderBio: string;
  portfolioUrl: string;
  techStack: string[];
  sampleProjects: { name: string; description?: string; url?: string }[];
  offerDescription: string;
  pricingNotes: string;
  postalAddress: string;
  scoreThreshold: number;
  replyToEmail: string;
  dailyCap: number;
  sendWindowStart: string;
  sendWindowEnd: string;
  timeZone: string;
  followUpsEnabled: boolean;
  searchWorldwide: boolean;
  outreachBasis: OutreachBasis;
};

type FormValues = Omit<SenderProfileValues, "techStack" | "sampleProjects"> & {
  techStack: string;
  sampleProjects: string;
};

type ApiResponse = { error?: string };

function toFormValues(values: SenderProfileValues): FormValues {
  return {
    ...values,
    techStack: values.techStack.join(", "),
    sampleProjects: formatProjects(values.sampleProjects),
  };
}

export function SenderProfileForm({
  initialValues,
}: {
  initialValues: SenderProfileValues;
}) {
  const router = useRouter();
  const [values, setValues] = useState(() => toFormValues(initialValues));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  function update<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    setIsSaving(true);

    const techStack = values.techStack
      .split(/[\n,]/)
      .map((item) => item.trim())
      .filter(Boolean);
    const sampleProjects = parseProjects(values.sampleProjects);

    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, techStack, sampleProjects }),
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setError(result.error ?? "The sender profile could not be saved.");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="sender-profile-form" onSubmit={handleSubmit}>
      <section className="sender-profile-section">
        <div className="sender-profile-section-heading">
          <span>01</span>
          <div>
            <p className="eyebrow">REAL SENDER IDENTITY</p>
            <h2>How you introduce yourself</h2>
            <p>
              Drafts use only details you provide here. Missing required details block
              drafting.
            </p>
          </div>
        </div>
        <div className="sender-profile-grid">
          <label className="form-field">
            <span>
              Your name <i>*</i>
            </span>
            <input
              value={values.senderName}
              onChange={(event) => update("senderName", event.target.value)}
              maxLength={120}
              autoComplete="name"
              required
            />
          </label>
          <label className="form-field">
            <span>
              Role <i>*</i>
            </span>
            <input
              value={values.senderRole}
              onChange={(event) => update("senderRole", event.target.value)}
              maxLength={120}
              placeholder="e.g. Freelance full-stack developer"
              required
            />
          </label>
          <label className="form-field field-wide">
            <span>
              Portfolio URL <i>*</i>
            </span>
            <input
              type="url"
              inputMode="url"
              value={values.portfolioUrl}
              onChange={(event) => update("portfolioUrl", event.target.value)}
              placeholder="https://your-portfolio.example"
              maxLength={2048}
              required
            />
          </label>
          <label className="form-field field-wide">
            <span>Short bio</span>
            <textarea
              value={values.senderBio}
              onChange={(event) => update("senderBio", event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="What you do and who you help. Keep it factual."
            />
          </label>
          <label className="form-field field-wide">
            <span>Technologies you work with</span>
            <input
              value={values.techStack}
              onChange={(event) => update("techStack", event.target.value)}
              maxLength={500}
              placeholder="Next.js, React, MongoDB"
            />
            <small>Separate entries with commas.</small>
          </label>
          <label className="form-field field-wide">
            <span>Sample projects you can honestly reference</span>
            <textarea
              value={values.sampleProjects}
              onChange={(event) => update("sampleProjects", event.target.value)}
              rows={5}
              maxLength={4000}
              placeholder="Glow Store | an online store for a beauty brand | https://example.com"
            />
            <small>
              One project per line, up to 8: name | what it is | link. First messages show
              the project closest to each business, so say who it was for. Leave blank if
              you prefer not to mention past work.
            </small>
          </label>
        </div>
      </section>

      <section className="sender-profile-section">
        <div className="sender-profile-section-heading">
          <span>02</span>
          <div>
            <p className="eyebrow">YOUR OFFER AND POLICY</p>
            <h2>What you can offer</h2>
            <p>Used to keep a draft relevant and include the required sender details.</p>
          </div>
        </div>
        <div className="sender-profile-grid">
          <label className="form-field field-wide">
            <span>
              Offer description <i>*</i>
            </span>
            <textarea
              value={values.offerDescription}
              onChange={(event) => update("offerDescription", event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Describe the real service you offer."
              required
            />
          </label>
          <label className="form-field field-wide">
            <span>Pricing notes</span>
            <textarea
              value={values.pricingNotes}
              onChange={(event) => update("pricingNotes", event.target.value)}
              rows={2}
              maxLength={500}
              placeholder="Optional. Leave blank if you do not want pricing mentioned."
            />
          </label>
          <label className="form-field field-wide">
            <span>
              Postal address for email footer <i>*</i>
            </span>
            <textarea
              value={values.postalAddress}
              onChange={(event) => update("postalAddress", event.target.value)}
              rows={2}
              maxLength={500}
              autoComplete="street-address"
              required
            />
            <small>This will be included in each draft. Keep it accurate.</small>
          </label>
          <label className="form-field">
            <span>Minimum lead score</span>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={values.scoreThreshold}
              onChange={(event) => update("scoreThreshold", Number(event.target.value))}
              required
            />
            <small>
              PRD default is 40. Only leads at or above this score may be drafted.
            </small>
          </label>
        </div>
      </section>

      <section className="sender-profile-section">
        <div className="sender-profile-section-heading">
          <span>03</span>
          <div>
            <p className="eyebrow">SENDING PREFERENCES</p>
            <h2>When approved emails may go out</h2>
            <p>
              Only approved drafts can be sent. The send processor observes these limits.
            </p>
          </div>
        </div>
        <div className="sender-profile-grid">
          <label className="form-field field-wide">
            <span>Reply-to inbox</span>
            <input
              type="email"
              autoComplete="email"
              value={values.replyToEmail}
              onChange={(event) => update("replyToEmail", event.target.value)}
              maxLength={254}
              placeholder="you@example.com"
            />
            <small>
              Replies go to this inbox. Sending stays disabled until the address and
              Resend settings are configured.
            </small>
          </label>
          <label className="form-field">
            <span>Daily send cap</span>
            <input
              type="number"
              min={1}
              max={100}
              step={1}
              value={values.dailyCap}
              onChange={(event) => update("dailyCap", Number(event.target.value))}
              required
            />
            <small>Starts at 20; the app never exceeds 100 or the warm-up limit.</small>
          </label>
          <label className="form-field">
            <span>Time zone</span>
            <input
              value={values.timeZone}
              onChange={(event) => update("timeZone", event.target.value)}
              maxLength={80}
              placeholder="Africa/Lagos"
              required
            />
            <small>
              Use an IANA name such as Africa/Lagos or Europe/London. The workspace time
              zone applies to all leads.
            </small>
          </label>
          <label className="form-field">
            <span>Send window starts</span>
            <input
              type="time"
              value={values.sendWindowStart}
              onChange={(event) => update("sendWindowStart", event.target.value)}
              required
            />
          </label>
          <label className="form-field">
            <span>Send window ends</span>
            <input
              type="time"
              value={values.sendWindowEnd}
              onChange={(event) => update("sendWindowEnd", event.target.value)}
              required
            />
            <small>
              Weekdays, in each recipient’s local time (from their country and city), so a
              London email goes out in London’s morning. Emails are spaced 3 to 12 minutes
              apart.
            </small>
          </label>
          <label className="form-field field-wide follow-up-setting">
            <span>Where to find leads</span>
            <span className="checkbox-field-row">
              <input
                type="checkbox"
                checked={values.searchWorldwide}
                onChange={(event) => update("searchWorldwide", event.target.checked)}
              />
              Search worldwide
            </span>
            <small>
              Daily preparation moves through {WORLD_CITY_COUNT} cities in{" "}
              {WORLD_COUNTRY_COUNT} countries, a different continent each time, using
              every active niche. Your saved searches still get a turn in every run.
              Countries that need consent before any marketing email to a company, such as
              Germany and Italy, are left out.
            </small>
          </label>
          <label className="form-field field-wide follow-up-setting">
            <span>Follow-up sequence</span>
            <span className="checkbox-field-row">
              <input
                type="checkbox"
                checked={values.followUpsEnabled}
                onChange={(event) => update("followUpsEnabled", event.target.checked)}
              />
              Enable up to two follow-up drafts
            </span>
            <small>
              When enabled, daily automation prepares the first follow-up 4 business days
              after the initial email and the second 9 business days after the initial
              email, at least 1 business day after the first follow-up. Every message
              waits for your approval. Replies, bounces, opt-outs, and “not interested”
              stop the sequence.
            </small>
          </label>
          <label className="form-field field-wide">
            <span>Outreach rule</span>
            <select
              value={values.outreachBasis}
              onChange={(event) =>
                update("outreachBasis", event.target.value as OutreachBasis)
              }
            >
              {OUTREACH_BASES.map((basis) => (
                <option value={basis} key={basis}>
                  {OUTREACH_BASIS_LABELS[basis]}
                </option>
              ))}
            </select>
            <small>
              Decides when your approval alone can send an email. A recorded permission
              always counts. Every email keeps the opt-out line and unsubscribe link, and
              suppressed addresses are never emailed. Cold email to people and businesses
              may need consent in Nigeria, Ghana, and South Africa; choosing a looser rule
              is your decision and your risk.
            </small>
          </label>
        </div>
      </section>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p className="form-success" role="status">
          Sender profile saved.
        </p>
      ) : null}
      <div className="sender-profile-actions">
        <button className="button-primary" type="submit" disabled={isSaving}>
          {isSaving ? "Saving…" : "Save sender profile"}
          {!isSaving ? <span aria-hidden="true">→</span> : null}
        </button>
      </div>
    </form>
  );
}
