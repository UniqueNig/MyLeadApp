import Link from "next/link";
import { connection } from "next/server";

import { BulkResearch } from "@/components/leads/bulk-research";
import { LeadToolbar } from "@/components/leads/lead-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { connectToDatabase } from "@/lib/db";
import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  type LeadStatus,
} from "@/lib/leads/constants";
import { escapeRegex } from "@/lib/leads/normalize";
import { PAGE_SIZES, pageWindow, parsePage } from "@/lib/pagination";
import {
  READINESS_LABELS,
  readinessStage,
  type ContactFilter,
} from "@/lib/leads/readiness";
import { serializeLead } from "@/lib/leads/serialize";
import { leadListQuerySchema } from "@/lib/leads/validation";
import { Lead, type LeadDocument } from "@/models/Lead";

const PRESENT = { $exists: true, $nin: [null, ""] };
const MISSING = { $in: [null, ""] };

type LeadListFilter = {
  status?: LeadDocument["status"];
  email?: typeof PRESENT | typeof MISSING;
  website?: typeof PRESENT | typeof MISSING;
  phone?: typeof PRESENT | typeof MISSING;
  emailSourceUrl?: typeof PRESENT;
  emailStatus?: LeadDocument["emailStatus"];
  $or?: Array<
    Partial<
      Record<
        "companyName" | "contactName" | "email" | "domain" | "niche" | "city" | "country",
        RegExp
      >
    >
  >;
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export default async function LeadsPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  const parsedFilters = leadListQuerySchema.safeParse({
    q: one(params.q),
    status: one(params.status),
    contact: one(params.contact),
  });
  const query = parsedFilters.success ? (parsedFilters.data.q ?? "") : "";
  const status = parsedFilters.success ? (parsedFilters.data.status ?? "") : "";
  const contact = parsedFilters.success ? (parsedFilters.data.contact ?? "") : "";
  const filter: LeadListFilter = {};
  if (status) filter.status = status;
  if (contact === "no_email") filter.email = MISSING;
  if (contact === "has_email") filter.email = PRESENT;
  if (contact === "website_no_email") {
    filter.email = MISSING;
    filter.website = PRESENT;
  }
  if (contact === "phone_only") {
    filter.email = MISSING;
    filter.phone = PRESENT;
  }
  if (contact === "no_contact") {
    filter.email = MISSING;
    filter.website = MISSING;
    filter.phone = MISSING;
  }
  if (contact === "ready") {
    filter.email = PRESENT;
    filter.emailSourceUrl = PRESENT;
    filter.emailStatus = "valid";
  }
  const filtered = Boolean(query || status || contact);
  if (query) {
    const search = new RegExp(escapeRegex(query), "i");
    filter.$or = [
      { companyName: search },
      { contactName: search },
      { email: search },
      { domain: search },
      { niche: search },
      { city: search },
      { country: search },
    ];
  }

  let leads = [] as ReturnType<typeof serializeLead>[];
  let total = 0;
  let pager = pageWindow(0, 1, PAGE_SIZES.leads);
  let loadError = false;
  try {
    await connectToDatabase();
    total = await Lead.countDocuments(filter);
    pager = pageWindow(total, parsePage(params.page), PAGE_SIZES.leads);
    const documents = await Lead.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(pager.skip)
      .limit(pager.pageSize);
    leads = documents.map(serializeLead);
  } catch {
    loadError = true;
  }

  return (
    <div className="leads-page">
      <div className="leads-heading-row">
        <div>
          <p className="eyebrow">YOUR BUSINESS PIPELINE</p>
          <h1>
            Leads<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">
            Keep every promising business and conversation in one place.
          </p>
        </div>
        <div className="leads-heading-mark" aria-hidden="true">
          ◉
        </div>
      </div>

      <LeadToolbar
        query={query}
        status={status as LeadStatus | ""}
        contact={contact as ContactFilter | ""}
      />

      {loadError ? (
        <div className="leads-error-panel" role="alert">
          <strong>Your leads could not be loaded.</strong>
          <p>Check the database connection and try refreshing the page.</p>
        </div>
      ) : (
        <>
          {!parsedFilters.success ? (
            <p className="filter-error" role="status">
              One of those filters wasn’t recognized. Showing all leads.
            </p>
          ) : null}
          {contact === "website_no_email" ? (
            <BulkResearch
              leadIds={leads
                .filter((lead) => !lead.enrichedAt && lead.website)
                .map((lead) => lead._id)}
            />
          ) : null}
          {contact === "phone_only" && leads.length ? (
            <p className="bulk-research">
              These businesses list a phone but no email.{" "}
              <Link href="/whatsapp">Open the WhatsApp outreach queue →</Link>
            </p>
          ) : null}
          <div className="leads-list-heading">
            <p>
              <strong>{total}</strong> {total === 1 ? "business" : "businesses"}
              {filtered ? " match these filters" : " saved"}
              {pager.totalPages > 1 ? ` · page ${pager.page} of ${pager.totalPages}` : ""}
            </p>
            <span>Domains are kept unique</span>
          </div>

          {leads.length > 0 ? (
            <div className="lead-list">
              <div className="lead-list-header" aria-hidden="true">
                <span>COMPANY</span>
                <span>NICHE</span>
                <span>LOCATION</span>
                <span>EMAIL</span>
                <span>STATUS</span>
                <span>ADDED</span>
              </div>
              {leads.map((lead) => (
                <Link className="lead-row" href={`/leads/${lead._id}`} key={lead._id}>
                  <div className="lead-company-cell">
                    <span className="lead-company-avatar" aria-hidden="true">
                      {lead.companyName.trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="lead-company-copy">
                      <strong>{lead.companyName}</strong>
                      <small>{lead.domain ?? lead.website ?? "Website not added"}</small>
                    </span>
                  </div>
                  <span className="lead-niche-cell">{lead.niche || "Uncategorized"}</span>
                  <span className="lead-location-cell">
                    {[lead.city, lead.country].filter(Boolean).join(", ") || "Not added"}
                  </span>
                  <span className="lead-email-cell">
                    <strong>{lead.email || "No email found"}</strong>
                    <small>{READINESS_LABELS[readinessStage(lead)]}</small>
                  </span>
                  <span className={`lead-status-pill status-${lead.status}`}>
                    {LEAD_STATUS_LABELS[lead.status]}
                  </span>
                  <time className="lead-added-cell" dateTime={lead.createdAt}>
                    {formatDate(lead.createdAt)}
                  </time>
                </Link>
              ))}
              <Pagination
                basePath="/leads"
                pager={pager}
                params={{ q: query, status, contact }}
                noun="leads"
              />
            </div>
          ) : (
            <section className="leads-empty-state">
              <div className="empty-state-mark" aria-hidden="true">
                ✳
              </div>
              <p className="eyebrow">A GOOD PLACE TO BEGIN</p>
              <h2>
                {filtered ? "No leads match those filters" : "Your lead list is clear"}
              </h2>
              <p>
                {filtered
                  ? "Try a different search or clear the filters to see all saved leads."
                  : "Add a business you already know or import a small CSV to start your pipeline."}
              </p>
              <div className="empty-state-actions">
                {filtered ? (
                  <Link className="button-secondary" href="/leads">
                    Clear filters
                  </Link>
                ) : null}
                <Link className="button-primary" href="/leads/new">
                  <span aria-hidden="true">＋</span> Add a lead
                </Link>
              </div>
            </section>
          )}

          <div className="lead-status-legend">
            <span>Pipeline status:</span>
            {LEAD_STATUSES.slice(0, 5).map((item) => (
              <span className={`legend-status status-${item}`} key={item}>
                <i /> {LEAD_STATUS_LABELS[item]}
              </span>
            ))}
            <span className="legend-more">and more as conversations progress</span>
          </div>
        </>
      )}
    </div>
  );
}
