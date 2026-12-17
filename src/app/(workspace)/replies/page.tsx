import Link from "next/link";
import { connection } from "next/server";

import { RepliesList, type ReplyItem } from "@/components/replies/replies-list";
import { Pagination } from "@/components/ui/pagination";
import { connectToDatabase } from "@/lib/db";
import { leadFinding } from "@/lib/drafts/findings";
import { PAGE_SIZES, pageWindow, parsePage } from "@/lib/pagination";
import { classifyReply, suggestReply } from "@/lib/replies/suggest";
import { EmailDraft } from "@/models/EmailDraft";
import { Lead } from "@/models/Lead";
import { Niche } from "@/models/Niche";
import { SentEmail } from "@/models/SentEmail";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export const metadata = { title: "Replies" };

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

  return (
    <div className="page-stack replies-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">CONVERSATIONS</p>
          <h1>
            Replies<span className="heading-period">.</span>
          </h1>
          <p>
            Everyone who answered your emails: what you sent, what they said, and a
            suggested answer you can edit and send from your own email.
          </p>
        </div>
      </div>

      {items.length ? (
        <>
          <RepliesList items={items} />
          <Pagination basePath="/replies" pager={pager} noun="replies" />
        </>
      ) : (
        <section className="leads-empty-state">
          <p className="eyebrow">NO REPLIES YET</p>
          <h2>Replies will appear here</h2>
          <p>
            When a business answers one of your emails, it shows up here with your
            original email and a suggested answer. You’ll also get an alert in your inbox.
            Meanwhile, keep approving drafts in the{" "}
            <Link href="/queue">Approval queue</Link>.
          </p>
        </section>
      )}
    </div>
  );
}
