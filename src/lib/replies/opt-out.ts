// Acts on what a reply says. "Remove us from your list" must be honoured
// straight away: the address and the business's domain go on the suppression
// list so Fieldnote never finds and emails them again. A plain "no" marks the
// lead as not interested.

import {
  addSuppression,
  applySuppressionToMatchingLeads,
  businessSuppressionDomain,
} from "@/lib/compliance/suppression";
import { Lead, type LeadDocument } from "@/models/Lead";
import { SentEmail } from "@/models/SentEmail";

const REMOVAL_REQUEST =
  /\b(remove (me|us|this (email|address))|take (me|us) off|unsubscribe|opt (me |us )?out|stop (emailing|contacting|sending|messaging)|(do not|don['’]?t|never) (email|contact|message) (me|us)|no (more|further) (emails?|contact)|mailing list|off your list|not to contact)\b/i;

const NOT_INTERESTED =
  /\b(no,? thanks?|no thank you|not interested|won['’]?t be working with you|not (be )?working with you|we['’]?re (all )?set|we already have|don['’]?t need|do not need|not for us|pass on this)\b/i;

export type ReplyIntent = "remove" | "not_interested" | "other";

export function replyIntent(text: string): ReplyIntent {
  // Their own words come first; quoted earlier messages follow "On … wrote:".
  const own = text.split(/\n\s*On .{0,120}wrote:|\n-{2,}\s*Original Message/i)[0].slice(0, 1500);
  if (REMOVAL_REQUEST.test(own)) return "remove";
  if (NOT_INTERESTED.test(own)) return "not_interested";
  return "other";
}

const CLOSED_STATUSES = ["unsubscribed", "bounced", "invalid", "won"];

/** Applies a reply's intent to the lead. Safe to run more than once. */
export async function applyReplyIntent(input: {
  lead: LeadDocument;
  replyText: string;
  /** The address the reply came from, which may differ from the one emailed. */
  replyFrom?: string;
}) {
  const intent = replyIntent(input.replyText);
  const { lead } = input;
  if (intent === "other" || CLOSED_STATUSES.includes(lead.status)) return intent;

  if (intent === "remove") {
    const leadId = lead._id.toString();
    const emails = [lead.email, input.replyFrom]
      .map((value) => value?.trim().toLowerCase())
      .filter((value, index, list): value is string => Boolean(value) && list.indexOf(value) === index);
    for (const email of emails) {
      await addSuppression({ type: "email", value: email, reason: "opt_out", leadId });
      await applySuppressionToMatchingLeads({ type: "email", value: email, reason: "opt_out" });
    }
    const domain = businessSuppressionDomain(lead);
    if (domain) {
      await addSuppression({ type: "domain", value: domain, reason: "opt_out", leadId });
      await applySuppressionToMatchingLeads({ type: "domain", value: domain, reason: "opt_out" });
    }
    await Lead.updateOne({ _id: lead._id }, { $set: { status: "unsubscribed" } });
    return intent;
  }

  if (!["not_interested", "lost"].includes(lead.status)) {
    await Lead.updateOne({ _id: lead._id }, { $set: { status: "not_interested" } });
  }
  return intent;
}

/**
 * Catches replies that arrived before this check existed. Looks at recent
 * replies whose lead is still open.
 */
export async function applyIntentToRecentReplies(limit = 100) {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const replies = await SentEmail.find({
    lastReplyAt: { $gte: since },
    replySnippet: { $exists: true, $ne: "" },
  })
    .sort({ lastReplyAt: -1 })
    .limit(limit)
    .select("leadId replySnippet replyFrom")
    .lean();
  let applied = 0;
  for (const reply of replies) {
    const lead = await Lead.findById(reply.leadId);
    if (!lead || CLOSED_STATUSES.includes(lead.status)) continue;
    const before = lead.status;
    await applyReplyIntent({
      lead,
      replyText: reply.replySnippet ?? "",
      replyFrom: reply.replyFrom,
    });
    const after = await Lead.findById(reply.leadId).select("status").lean();
    if (after && after.status !== before) applied += 1;
  }
  return applied;
}
