import Link from "next/link";
import { connection } from "next/server";

import {
  WhatsappQueue,
  type WhatsappQueueItem,
} from "@/components/whatsapp/whatsapp-queue";
import { Pagination } from "@/components/ui/pagination";
import { connectToDatabase } from "@/lib/db";
import type { LeadStatus } from "@/lib/leads/constants";
import { whatsappDigits } from "@/lib/leads/contact-links";
import { pickWhatsappNumber } from "@/lib/whatsapp/mobile";
import { PAGE_SIZES, pageWindow, parsePage } from "@/lib/pagination";
import { localDayRange } from "@/lib/sending/time";
import {
  ACTIVE_WHATSAPP_STAGES,
  SUGGESTED_DAILY_MESSAGES,
  whatsappFollowUp,
  whatsappOpener,
  type WhatsappStage,
} from "@/lib/whatsapp/outreach";
import { Lead } from "@/models/Lead";
import { Niche } from "@/models/Niche";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export const metadata = { title: "WhatsApp outreach" };

const OPEN_STAGES: WhatsappStage[] = ACTIVE_WHATSAPP_STAGES;

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Conversations already in progress stay on every page; they are few and need
// attention. Only the not-yet-contacted list is paged.
const MAX_IN_PROGRESS = 200;

export default async function WhatsappPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  await connectToDatabase();

  const phoneOnly = {
    phone: { $exists: true, $nin: [null, ""] },
    email: { $in: [null, ""] },
    status: { $in: ["new", "qualified"] as LeadStatus[] },
  };
  // Not contacted yet, including ones opened in WhatsApp but not confirmed sent.
  const readyFilter = {
    ...phoneOnly,
    $or: [
      { whatsappOutreach: { $exists: false } },
      { "whatsappOutreach.stage": "opened" as WhatsappStage },
    ],
  };
  const readyTotal = await Lead.countDocuments(readyFilter);
  const pager = pageWindow(readyTotal, parsePage(params.page), PAGE_SIZES.whatsapp);

  const [settings, niches, inProgress, ready] = await Promise.all([
    WorkspaceSettings.findOne({ key: "owner" }).select("senderName senderRole timeZone"),
    Niche.find({ active: true }).select("name pitchAngles").lean(),
    Lead.find({ ...phoneOnly, "whatsappOutreach.stage": { $in: OPEN_STAGES } })
      .sort({ "whatsappOutreach.messagedAt": 1, _id: 1 })
      .limit(MAX_IN_PROGRESS),
    Lead.find(readyFilter)
      .sort({ score: -1, createdAt: -1, _id: -1 })
      .skip(pager.skip)
      .limit(pager.pageSize),
  ]);
  const leads = [...inProgress, ...ready];

  const sender = {
    senderName: settings?.senderName ?? "",
    senderRole: settings?.senderRole ?? "",
  };
  const timeZone = settings?.timeZone || "Africa/Lagos";
  const pitchByNiche = new Map(
    niches.map((niche) => [niche.name.toLocaleLowerCase("en"), niche.pitchAngles[0]]),
  );

  const now = new Date();
  let unreachableNumbers = 0;
  let landlineNumbers = 0;
  const items: WhatsappQueueItem[] = [];
  for (const lead of leads) {
    const inProgress = Boolean(
      lead.whatsappOutreach && lead.whatsappOutreach.stage !== "opened",
    );
    // Conversations already under way stay, whatever the number type.
    const picked = pickWhatsappNumber(lead.phone, lead.country);
    const digits =
      picked.kind === "mobile"
        ? picked.digits
        : inProgress
          ? whatsappDigits(lead.phone, lead.country)
          : undefined;
    if (!digits) {
      if (picked.kind === "landline") landlineNumbers += 1;
      else unreachableNumbers += 1;
      continue;
    }
    const pitch = lead.niche
      ? pitchByNiche.get(lead.niche.toLocaleLowerCase("en"))
      : undefined;
    items.push({
      _id: lead._id.toString(),
      companyName: lead.companyName,
      city: lead.city ?? "",
      niche: lead.niche ?? "",
      phone: lead.phone ?? "",
      digits,
      stage: lead.whatsappOutreach?.stage ?? null,
      openedAt: lead.whatsappOutreach?.openedAt?.toISOString() ?? null,
      messagedAt: lead.whatsappOutreach?.messagedAt?.toISOString() ?? null,
      followUpDueAt: lead.whatsappOutreach?.followUpDueAt?.toISOString() ?? null,
      followUpDue:
        lead.whatsappOutreach?.stage === "messaged" &&
        Boolean(lead.whatsappOutreach.followUpDueAt) &&
        lead.whatsappOutreach.followUpDueAt!.getTime() <= now.getTime(),
      opener: whatsappOpener(lead, sender, pitch),
      followUp: whatsappFollowUp(lead, sender, pitch),
    });
  }

  const today = localDayRange(new Date(), timeZone);
  const messagedToday = await Lead.countDocuments({
    $or: [
      { "whatsappOutreach.messagedAt": { $gte: today.start, $lt: today.end } },
      { "whatsappOutreach.followedUpAt": { $gte: today.start, $lt: today.end } },
    ],
  });

  return (
    <div className="page-stack whatsapp-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">PHONE-FIRST OUTREACH</p>
          <h1>
            WhatsApp outreach<span className="heading-period">.</span>
          </h1>
          <p>
            For businesses that list a phone number but no email. Ask first, one person at
            a time, and move to email only when they agree.
          </p>
        </div>
      </div>

      {!sender.senderName ? (
        <p className="form-error" role="alert">
          Add your name and role in <Link href="/settings">Settings</Link> so messages can
          introduce you.
        </p>
      ) : null}

      <WhatsappQueue
        items={items}
        messagedToday={messagedToday}
        dailySuggestion={SUGGESTED_DAILY_MESSAGES}
        unreachableNumbers={unreachableNumbers}
        landlineNumbers={landlineNumbers}
      />
      {pager.totalPages > 1 ? (
        <Pagination basePath="/whatsapp" pager={pager} noun="businesses to message" />
      ) : null}
    </div>
  );
}
