import Link from "next/link";
import { connection } from "next/server";

import {
  WhatsappQueue,
  type WhatsappQueueItem,
} from "@/components/whatsapp/whatsapp-queue";
import { connectToDatabase } from "@/lib/db";
import { whatsappDigits } from "@/lib/leads/contact-links";
import { localDayRange } from "@/lib/sending/time";
import {
  SUGGESTED_DAILY_MESSAGES,
  whatsappFollowUp,
  whatsappOpener,
  type WhatsappStage,
} from "@/lib/whatsapp/outreach";
import { Lead } from "@/models/Lead";
import { Niche } from "@/models/Niche";
import { WorkspaceSettings } from "@/models/WorkspaceSettings";

export const metadata = { title: "WhatsApp outreach" };

const OPEN_STAGES: WhatsappStage[] = ["messaged", "followed_up", "replied", "agreed"];

export default async function WhatsappPage() {
  await connection();
  await connectToDatabase();

  const [settings, niches, leads] = await Promise.all([
    WorkspaceSettings.findOne({ key: "owner" }).select("senderName senderRole timeZone"),
    Niche.find({ active: true }).select("name pitchAngles").lean(),
    Lead.find({
      phone: { $exists: true, $nin: [null, ""] },
      email: { $in: [null, ""] },
      status: { $in: ["new", "qualified"] },
      $or: [
        { whatsappOutreach: { $exists: false } },
        { "whatsappOutreach.stage": { $in: OPEN_STAGES } },
      ],
    })
      .sort({ score: -1, createdAt: -1 })
      .limit(200),
  ]);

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
  const items: WhatsappQueueItem[] = [];
  for (const lead of leads) {
    const digits = whatsappDigits(lead.phone, lead.country);
    if (!digits) {
      unreachableNumbers += 1;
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
      messagedAt: lead.whatsappOutreach?.messagedAt?.toISOString() ?? null,
      followUpDueAt: lead.whatsappOutreach?.followUpDueAt?.toISOString() ?? null,
      followUpDue:
        lead.whatsappOutreach?.stage === "messaged" &&
        Boolean(lead.whatsappOutreach.followUpDueAt) &&
        lead.whatsappOutreach.followUpDueAt!.getTime() <= now.getTime(),
      opener: whatsappOpener(lead, sender, pitch),
      followUp: whatsappFollowUp(sender, pitch),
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
      />
    </div>
  );
}
