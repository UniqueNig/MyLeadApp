import type { Metadata } from "next";
import Link from "next/link";

import { LeadForm } from "@/components/leads/lead-form";

export const metadata: Metadata = { title: "Add a lead" };

export default function NewLeadPage() {
  return (
    <div className="lead-edit-page">
      <Link className="back-link" href="/leads">
        <span aria-hidden="true">←</span> Back to leads
      </Link>
      <div className="lead-edit-heading">
        <p className="eyebrow">ADD A BUSINESS</p>
        <h1>
          Add a lead<span className="heading-period">.</span>
        </h1>
        <p className="page-subtitle">
          Save public business details now. Email verification comes before any outreach.
        </p>
      </div>
      <div className="lead-edit-layout">
        <LeadForm />
        <aside className="lead-form-aside">
          <span className="aside-icon" aria-hidden="true">
            ✳
          </span>
          <h2>
            A useful lead
            <br />
            starts with a real signal.
          </h2>
          <p>
            Add an observation or context to the notes. It will help make future outreach
            specific and honest.
          </p>
          <div className="form-aside-rule" />
          <p className="form-aside-small">
            Only use contact details that the business has published publicly.
          </p>
        </aside>
      </div>
    </div>
  );
}
