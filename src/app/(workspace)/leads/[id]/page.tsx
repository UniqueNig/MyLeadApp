import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import mongoose from "mongoose";

import { LeadForm } from "@/components/leads/lead-form";
import { LeadEnrichment } from "@/components/leads/lead-enrichment";
import { LeadContactFinder } from "@/components/leads/lead-contact-finder";
import { LeadCompliance } from "@/components/leads/lead-compliance";
import { LeadPermission } from "@/components/leads/lead-permission";
import { LeadDraft } from "@/components/leads/lead-draft";
import { LeadStatusActions } from "@/components/leads/lead-status-actions";
import { connectToDatabase } from "@/lib/db";
import { serializeEmailDraft } from "@/lib/drafts/serialize";
import { EMAIL_STATUS_LABELS, LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import { whatsappDigits } from "@/lib/leads/contact-links";
import {
  READINESS_LABELS,
  readinessStage,
  readinessSteps,
  type ReadinessStepState,
} from "@/lib/leads/readiness";
import { serializeLead } from "@/lib/leads/serialize";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

type PageProps = { params: Promise<{ id: string }> };

const STEP_MARKS: Record<ReadinessStepState, string> = {
  done: "✓",
  missing: "○",
  pending: "◌",
  failed: "✕",
  na: "–",
};

export const metadata: Metadata = { title: "Lead details" };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

export default async function LeadDetailPage({ params }: PageProps) {
  await connection();
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();

  await connectToDatabase();
  const document = await Lead.findById(id);
  if (!document) notFound();
  const lead = serializeLead(document);
  const stage = readinessStage(lead);
  const outreachRules = await WorkspaceSettings.findOne({ key: "owner" })
    .select("outreachBasis")
    .lean();
  const steps = readinessSteps(lead, outreachRules?.outreachBasis);
  const whatsapp = whatsappDigits(lead.phone, lead.country);
  const pendingDraft = await EmailDraft.findOne({
    leadId: document._id,
    sequenceStep: 0,
    status: { $in: ["pending", "approved"] },
  }).sort({ version: -1 });

  return (
    <div className="lead-detail-page">
      <Link className="back-link" href="/leads">
        <span aria-hidden="true">←</span> Back to leads
      </Link>

      <div className="lead-detail-heading">
        <div className="lead-detail-title-group">
          <span className="lead-detail-avatar" aria-hidden="true">
            {lead.companyName.trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <p className="eyebrow">BUSINESS RECORD</p>
            <h1>
              {lead.companyName}
              <span className="heading-period">.</span>
            </h1>
            <p className="lead-detail-subtitle">
              {[lead.city, lead.country].filter(Boolean).join(", ") ||
                "Location not added"}
              {lead.niche ? ` · ${lead.niche}` : ""}
            </p>
          </div>
        </div>
        <span className={`lead-status-pill status-${lead.status}`}>
          {LEAD_STATUS_LABELS[lead.status]}
        </span>
      </div>
      <LeadStatusActions leadId={lead._id} />

      <div className="lead-detail-layout">
        <section className="lead-detail-editor-card">
          <LeadEnrichment lead={lead} />
          <LeadContactFinder lead={lead} />
          <LeadCompliance lead={lead} />
          <LeadPermission lead={lead} />
          <LeadDraft
            leadId={lead._id}
            initialDraft={pendingDraft ? serializeEmailDraft(pendingDraft) : null}
          />
          <div className="detail-card-heading">
            <div>
              <p className="eyebrow">BUSINESS INFORMATION</p>
              <h2>Keep the record current</h2>
            </div>
            <span className="detail-edit-mark" aria-hidden="true">
              ✎
            </span>
          </div>
          <LeadForm lead={lead} />
        </section>

        <aside className="lead-facts-card">
          <div className="facts-card-heading">
            <span className="facts-card-icon" aria-hidden="true">
              ◉
            </span>
            <div>
              <p className="eyebrow">AT A GLANCE</p>
              <h2>Lead details</h2>
            </div>
          </div>

          <section className="lead-readiness" aria-labelledby="lead-readiness-title">
            <p className="eyebrow" id="lead-readiness-title">
              CONTACT READINESS
            </p>
            <strong className={`readiness-stage readiness-${stage}`}>
              {READINESS_LABELS[stage]}
            </strong>
            <ol className="readiness-steps">
              {steps.map((step) => (
                <li className={`readiness-step step-${step.state}`} key={step.key}>
                  <span className="readiness-mark" aria-hidden="true">
                    {STEP_MARKS[step.state]}
                  </span>
                  <span className="readiness-label">{step.label}</span>
                  <span className="readiness-detail">{step.detail}</span>
                </li>
              ))}
            </ol>
          </section>

          <dl className="lead-facts-list">
            <div>
              <dt>Email status</dt>
              <dd>
                {lead.email ? (
                  <>
                    <span className={`email-status-dot email-${lead.emailStatus}`} />
                    {EMAIL_STATUS_LABELS[lead.emailStatus]}
                  </>
                ) : (
                  "No email found"
                )}
              </dd>
            </div>
            <div>
              <dt>Website domain</dt>
              <dd>{lead.domain ?? "Not added"}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>
                {lead.phone ? (
                  <>
                    <a href={`tel:${lead.phone.split(/[;,/]/)[0].trim()}`}>
                      {lead.phone}
                    </a>
                    {whatsapp ? (
                      <a
                        href={`https://wa.me/${whatsapp}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        WhatsApp ↗
                      </a>
                    ) : null}
                  </>
                ) : (
                  "Not listed"
                )}
              </dd>
            </div>
            <div>
              <dt>Lead score</dt>
              <dd>{lead.score > 0 ? `${lead.score} / 100` : "Not scored yet"}</dd>
            </div>
            <div>
              <dt>Next action</dt>
              <dd>
                {lead.nextActionAt ? formatDate(lead.nextActionAt) : "Not scheduled"}
              </dd>
            </div>
            <div>
              <dt>Added</dt>
              <dd>{formatDate(lead.createdAt)}</dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>{formatDate(lead.updatedAt)}</dd>
            </div>
            {lead.enrichedAt ? (
              <div>
                <dt>Website researched</dt>
                <dd>{formatDate(lead.enrichedAt)}</dd>
              </div>
            ) : null}
            {lead.source ? (
              <div>
                <dt>Found through</dt>
                <dd>{lead.source === "openstreetmap" ? "OpenStreetMap" : lead.source}</dd>
              </div>
            ) : null}
          </dl>

          {lead.website ? (
            <a
              className="lead-website-link"
              href={lead.website}
              target="_blank"
              rel="noreferrer"
            >
              Visit business website <span aria-hidden="true">↗</span>
            </a>
          ) : null}

          {lead.emailSourceUrl ? (
            <a
              className="lead-website-link"
              href={lead.emailSourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              View published email source <span aria-hidden="true">↗</span>
            </a>
          ) : null}

          <section className="lead-evidence-section">
            <p className="eyebrow">NEED SIGNALS</p>
            {lead.needSignals.length ? (
              <ul className="lead-signal-list">
                {lead.needSignals.map((signal) => (
                  <li key={signal.key}>
                    <strong>{signal.key.replace(/_/g, " ")}</strong>
                    {signal.evidence ? <span>{signal.evidence}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                Run website research to check for public signals that may fit this niche.
              </p>
            )}
          </section>

          {lead.detectedTools.length ? (
            <section className="lead-evidence-section">
              <p className="eyebrow">TOOLS DETECTED</p>
              <p>{lead.detectedTools.join(", ")}</p>
            </section>
          ) : null}

          {lead.websiteSnapshot ? (
            <details className="lead-snapshot-details">
              <summary>Website research snapshot</summary>
              <pre>{lead.websiteSnapshot}</pre>
            </details>
          ) : null}

          <div className="verification-callout">
            <span aria-hidden="true">⌑</span>
            <p>
              {!lead.email
                ? "No public email was found for this business yet. Fieldnote will not guess an address; a published email must be found and verified before a draft can be prepared."
                : lead.emailStatus === "valid"
                  ? "This address passed the technical checks (format, mail routing, not disposable). That does not prove the mailbox is monitored or that the business agreed to marketing. Owner approval is still required before sending."
                  : "This address must pass the technical checks before it can be added to an outreach draft."}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
