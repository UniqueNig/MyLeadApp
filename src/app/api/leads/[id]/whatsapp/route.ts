import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiSession } from "@/lib/auth/api";
import { connectToDatabase } from "@/lib/db";
import { serializeLead } from "@/lib/leads/serialize";
import {
  FOLLOW_UP_AFTER_DAYS,
  WHATSAPP_STAGES,
  type WhatsappStage,
} from "@/lib/whatsapp/outreach";
import { Lead } from "@/models/Lead";

const actionSchema = z
  .object({
    action: z.enum([...WHATSAPP_STAGES, "reset", "save_reply"]),
    /** The message the owner sent (opener or follow-up), kept for the Replies page. */
    text: z.string().trim().max(2000).optional(),
    /** Their reply, pasted by the owner (WhatsApp can't be read automatically). */
    replyText: z.string().trim().max(2000).optional(),
  })
  .strict();

const IN_CONVERSATION: WhatsappStage[] = ["messaged", "followed_up", "replied", "agreed"];

// Which stages each action may follow. `undefined` means "not contacted yet".
const ALLOWED_FROM: Record<WhatsappStage, (WhatsappStage | undefined)[]> = {
  opened: [undefined],
  messaged: [undefined, "opened"],
  not_on_whatsapp: [undefined, "opened", "messaged"],
  followed_up: ["messaged"],
  replied: ["messaged", "followed_up"],
  agreed: ["messaged", "followed_up", "replied"],
  declined: ["messaged", "followed_up", "replied", "agreed"],
  no_response: ["messaged", "followed_up"],
};

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireApiSession(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose an outreach step." }, { status: 400 });
  }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose an outreach step." }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const lead = await Lead.findById(id);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

    const { action } = parsed.data;
    const current = lead.whatsappOutreach?.stage;
    const now = new Date();

    if (action === "save_reply") {
      const outreach = lead.whatsappOutreach;
      if (!outreach || !IN_CONVERSATION.includes(outreach.stage)) {
        return NextResponse.json(
          { error: "Mark this business as messaged before adding their reply." },
          { status: 409 },
        );
      }
      outreach.replyText = parsed.data.replyText ?? "";
      if (outreach.stage === "messaged" || outreach.stage === "followed_up") {
        outreach.stage = "replied";
        outreach.respondedAt ??= now;
        outreach.followUpDueAt = undefined;
      }
      lead.markModified("whatsappOutreach");
    } else if (action === "reset") {
      lead.whatsappOutreach = undefined;
    } else {
      // A repeated click on the same step is harmless; keep the first record.
      if (current === action) {
        return NextResponse.json({ lead: serializeLead(lead) });
      }
      if (!ALLOWED_FROM[action].includes(current)) {
        return NextResponse.json(
          { error: "That step doesn’t follow the current outreach status." },
          { status: 409 },
        );
      }
      const record = {
        stage: action,
        openedAt: lead.whatsappOutreach?.openedAt,
        messagedAt: lead.whatsappOutreach?.messagedAt,
        followUpDueAt: lead.whatsappOutreach?.followUpDueAt,
        followedUpAt: lead.whatsappOutreach?.followedUpAt,
        respondedAt: lead.whatsappOutreach?.respondedAt,
        messageText: lead.whatsappOutreach?.messageText,
        followUpText: lead.whatsappOutreach?.followUpText,
        replyText: lead.whatsappOutreach?.replyText,
      };
      const text = parsed.data.text;
      if (text && (action === "opened" || action === "messaged"))
        record.messageText = text;
      if (text && action === "followed_up") record.followUpText = text;
      if (parsed.data.replyText !== undefined) record.replyText = parsed.data.replyText;
      if (action === "opened") record.openedAt = now;
      if (action === "messaged") {
        record.messagedAt = now;
        record.followUpDueAt = new Date(
          now.getTime() + FOLLOW_UP_AFTER_DAYS * 24 * 60 * 60 * 1000,
        );
      }
      if (action === "followed_up") {
        record.followedUpAt = now;
        record.followUpDueAt = undefined;
      }
      if (["replied", "agreed", "declined"].includes(action)) {
        record.respondedAt ??= now;
        record.followUpDueAt = undefined;
      }
      if (action === "no_response" || action === "not_on_whatsapp") {
        record.followUpDueAt = undefined;
      }
      lead.whatsappOutreach = record;

      if (
        action === "declined" &&
        ["new", "qualified", "drafted"].includes(lead.status)
      ) {
        lead.status = "not_interested";
      }
    }

    await lead.save();
    return NextResponse.json({ lead: serializeLead(lead) });
  } catch {
    return NextResponse.json(
      { error: "The outreach step could not be saved. Try again shortly." },
      { status: 503 },
    );
  }
}
