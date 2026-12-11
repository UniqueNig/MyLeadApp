import type { Metadata } from "next";
import { connection } from "next/server";

import {
  SenderProfileForm,
  type SenderProfileValues,
} from "@/components/settings/sender-profile-form";
import { connectToDatabase } from "@/lib/db";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";
import { getAppEnv } from "@/lib/env";
import { SendingControl } from "@/components/settings/sending-control";

export const metadata: Metadata = { title: "Settings" };

const EMPTY_PROFILE: SenderProfileValues = {
  senderName: "",
  senderRole: "",
  senderBio: "",
  portfolioUrl: "",
  techStack: [],
  sampleProjects: [],
  offerDescription: "",
  pricingNotes: "",
  postalAddress: "",
  scoreThreshold: 40,
  replyToEmail: "",
  dailyCap: 20,
  sendWindowStart: "09:00",
  sendWindowEnd: "16:00",
  timeZone: "Africa/Lagos",
  followUpsEnabled: false,
  searchWorldwide: true,
  outreachBasis: "consent_required",
};

export default async function SettingsPage() {
  await connection();
  await connectToDatabase();
  const settings = await WorkspaceSettings.findOne({ key: "owner" }).lean();
  const env = getAppEnv();
  const initialValues: SenderProfileValues = settings
    ? {
        senderName: settings.senderName,
        senderRole: settings.senderRole,
        senderBio: settings.senderBio,
        portfolioUrl: settings.portfolioUrl,
        techStack: settings.techStack,
        sampleProjects: settings.sampleProjects.map((project) => ({
          name: project.name,
          description: project.description,
          url: project.url,
        })),
        offerDescription: settings.offerDescription,
        pricingNotes: settings.pricingNotes ?? "",
        postalAddress: settings.postalAddress,
        scoreThreshold: settings.scoreThreshold,
        replyToEmail: settings.replyToEmail ?? "",
        dailyCap: settings.dailyCap ?? 20,
        sendWindowStart: settings.sendWindowStart ?? "09:00",
        sendWindowEnd: settings.sendWindowEnd ?? "16:00",
        timeZone: settings.timeZone ?? "Africa/Lagos",
        followUpsEnabled: settings.followUpsEnabled ?? false,
        searchWorldwide: settings.searchWorldwide ?? true,
        outreachBasis: settings.outreachBasis ?? "consent_required",
      }
    : EMPTY_PROFILE;

  return (
    <div className="page-stack settings-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE DETAILS</p>
          <h1>
            Settings<span className="heading-period">.</span>
          </h1>
          <p>Set your real sender identity and the minimum lead score for drafting.</p>
        </div>
      </div>
      <div className="settings-security-note">
        <span aria-hidden="true">✳</span>
        <p>
          AI keys and email provider credentials remain in server environment variables.
          The scheduled sender only processes drafts you approve.
        </p>
      </div>
      <div className="settings-security-note">
        <span aria-hidden="true">✉</span>
        <p>
          Resend configuration: API key {env.RESEND_API_KEY ? "configured" : "missing"},
          sender address {env.RESEND_FROM_EMAIL ? "configured" : "missing"}, webhook
          secret {env.RESEND_WEBHOOK_SECRET ? "configured" : "missing"}. Secret values
          stay in server environment variables.
        </p>
      </div>
      <SenderProfileForm initialValues={initialValues} />
      <SendingControl />
    </div>
  );
}
