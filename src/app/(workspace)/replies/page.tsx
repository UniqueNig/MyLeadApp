import Link from "next/link";
import { connection } from "next/server";

import { RepliesList, type ReplyItem } from "@/components/replies/replies-list";
import {
  WhatsappReplies,
  type WhatsappReplyItem,
} from "@/components/replies/whatsapp-replies";
import { Pagination } from "@/components/ui/pagination";
import { connectToDatabase } from "@/lib/db";
import { leadFinding } from "@/lib/drafts/findings";
import { whatsappDigits } from "@/lib/leads/contact-links";
import { PAGE_SIZES, pageWindow, parsePage } from "@/lib/pagination";
import { classifyReply, suggestReply } from "@/lib/replies/suggest";
import { newSampleLink, STUDIO_SAMPLES_URL } from "@/lib/samples/studio-link";
import { pickWhatsappNumber } from "@/lib/whatsapp/mobile";
import { whatsappOpener } from "@/lib/whatsapp/outreach";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { Niche } from "@/models/Niche";
import { SentEmail } from "@/models/SentEmail";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export const metadata = { title: "Replies" };

const MAX_WHATSAPP_REPLIES = 50;

/** The mobile number to hand to the sample builder, if the listing has one. */
function mobileDigits(phone?: string, country?: string) {
  const picked = pickWhatsappNumber(phone, country);
  return picked.kind === "mobile" ? picked.digits : null;
}

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RepliesPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  await connectToDatabase();

  const filter = { repliedAt: { $exists: true } };
  const total = await SentEmail.countDocuments(filter);
  const pager = pageWindow(total, parsePage(params.page), PAGE_SIZES.whatsapp);
  const [records, settings, niches] = await Promise.all([
    SentEmail.find(filter)
      .sort({ lastReplyAt: -1, repliedAt: -1, _id: -1 })
      .skip(pager.skip)
      .limit(pager.pageSize)
      .lean(),
    WorkspaceSettings.findOne({ key: "owner" })
      .select("senderName senderRole portfolioUrl")
      .lean(),
    Niche.find({ active: true }).select("name pitchAngles").lean(),
  ]);

  const [leads, drafts] = await Promise.all([
    Lead.find({ _id: { $in: records.map((record) => record.leadId) } }).lean(),
    EmailDraft.find({ _id: { $in: records.map((record) => record.draftId) } })
      .select("subject body")
      .lean(),
  ]);
  const leadById = new Map(leads.map((lead) => [lead._id.toString(), lead]));
  const draftById = new Map(drafts.map((draft) => [draft._id.toString(), draft]));
  const pitchByNiche = new Map(
    niches.map((niche) => [niche.name.toLocaleLowerCase("en"), niche.pitchAngles[0]]),
  );
  const sender = {
    name: settings?.senderName ?? "",
    role: settings?.senderRole ?? "",
    portfolioUrl: settings?.portfolioUrl ?? "",
  };

  const items: ReplyItem[] = records.flatMap((record) => {
    const lead = leadById.get(record.leadId.toString());
    if (!lead) return [];
    const draft = draftById.get(record.draftId.toString());
    const replyText = record.replySnippet ?? "";
    const kind = classifyReply(replyText);
    const finding = leadFinding(
      { companyName: lead.companyName, city: lead.city, needSignals: lead.needSignals },
      lead.niche ? pitchByNiche.get(lead.niche.toLocaleLowerCase("en")) : undefined,
    );
    return [
      {
        sentEmailId: record._id.toString(),
        leadId: lead._id.toString(),
        sampleUrl: newSampleLink({
          ...lead,
          whatsappDigits: mobileDigits(lead.phone, lead.country),
        }),
        companyName: lead.companyName,
        location: [lead.city, lead.country].filter(Boolean).join(", "),
        leadStatus: lead.status,
        sentAt: record.sentAt?.toISOString() ?? null,
        repliedAt: (record.lastReplyAt ?? record.repliedAt)?.toISOString() ?? null,
        sentTo: record.to,
        sentSubject: draft?.subject ?? record.subject,
        sentBody: draft?.body ?? "",
        replyFrom: record.replyFrom ?? lead.email ?? record.to,
        replySubject: record.replySubject ?? `Re: ${record.subject}`,
        replyText,
        kind,
        suggestion: suggestReply({
          kind,
          companyName: lead.companyName,
          contactName: lead.contactName,
          finding,
          sender,
        }),
      },
    ];
  });

  // WhatsApp conversations: businesses marked as replied or agreed, or with a
  // pasted reply. WhatsApp can't be read automatically, so the owner pastes it.
  const whatsappLeads = await Lead.find({
    $or: [
      { "whatsappOutreach.stage": { $in: ["replied", "agreed"] } },
      { "whatsappOutreach.replyText": { $exists: true, $nin: [null, ""] } },
    ],
    "whatsappOutreach.stage": { $nin: ["declined", "no_response", "not_on_whatsapp"] },
  })
    .sort({ "whatsappOutreach.respondedAt": -1, _id: -1 })
    .limit(MAX_WHATSAPP_REPLIES);
  const fullSender = await WorkspaceSettings.findOne({ key: "owner" })
    .select("senderName senderRole portfolioUrl sampleProjects")
    .lean();
  const whatsappItems: WhatsappReplyItem[] = whatsappLeads.map((lead) => {
    const outreach = lead.whatsappOutreach!;
    const pitch = lead.niche
      ? pitchByNiche.get(lead.niche.toLocaleLowerCase("en"))
      : undefined;
    const picked = pickWhatsappNumber(lead.phone, lead.country);
    const finding = leadFinding(
      { companyName: lead.companyName, city: lead.city, needSignals: lead.needSignals },
      pitch,
    );
    const digits =
      picked.kind === "mobile"
        ? picked.digits
        : (whatsappDigits(lead.phone, lead.country) ?? null);
    return {
      leadId: lead._id.toString(),
      sampleUrl: newSampleLink({ ...lead, whatsappDigits: digits }),
      companyName: lead.companyName,
      location: [lead.city, lead.country].filter(Boolean).join(", "),
      phone: lead.phone ?? "",
      digits,
      stage: outreach.stage,
      messagedAt: outreach.messagedAt?.toISOString() ?? null,
      respondedAt: outreach.respondedAt?.toISOString() ?? null,
      sentText:
        outreach.messageText ??
        whatsappOpener(
          lead,
          {
            senderName: fullSender?.senderName ?? "",
            senderRole: fullSender?.senderRole ?? "",
            portfolioUrl: fullSender?.portfolioUrl,
            sampleProjects: fullSender?.sampleProjects,
          },
          pitch,
        ),
      sentTextIsExact: Boolean(outreach.messageText),
      followUpText: outreach.followUpText ?? "",
      replyText: outreach.replyText ?? "",
      finding,
    };
  });

  return (
    <div className="page-stack replies-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">CONVERSATIONS</p>
          <h1>
            Replies<span className="heading-period">.</span>
          </h1>
          <p>
            Everyone who answered you, by email or WhatsApp: what you sent, what they
            said, and a suggested answer you can edit and send.
          </p>
        </div>
        <a
          className="button-secondary"
          href={STUDIO_SAMPLES_URL}
          target="_blank"
          rel="noreferrer"
        >
          Open Samples in Studio ↗
        </a>
      </div>

      {whatsappItems.length ? (
        <section className="replies-section">
          <div className="whatsapp-section-heading">
            <h2>
              WhatsApp <span>{whatsappItems.length}</span>
            </h2>
            <p>
              Paste their reply from WhatsApp to get a suggested answer. Businesses appear
              here when you click “They replied” on the WhatsApp page.
            </p>
          </div>
          <WhatsappReplies items={whatsappItems} />
        </section>
      ) : null}

      {items.length ? (
        <section className="replies-section">
          <div className="whatsapp-section-heading">
            <h2>
              Email <span>{total}</span>
            </h2>
            <p>Detected automatically when a business replies to your email.</p>
          </div>
          <RepliesList items={items} />
          <Pagination basePath="/replies" pager={pager} noun="replies" />
        </section>
      ) : whatsappItems.length ? null : (
        <section className="leads-empty-state">
          <p className="eyebrow">NO REPLIES YET</p>
          <h2>Replies will appear here</h2>
          <p>
            When a business answers one of your emails, it shows up here with your
            original email and a suggested answer, and you get an alert in your inbox. For
            WhatsApp, click “They replied” on the WhatsApp page. Meanwhile, keep approving
            drafts in the <Link href="/queue">Approval queue</Link>.
          </p>
        </section>
      )}
    </div>
  );
}
