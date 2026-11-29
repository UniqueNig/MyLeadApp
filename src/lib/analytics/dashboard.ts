import { LEAD_STATUSES, type LeadStatus } from "@/lib/leads/constants";
import { Lead } from "@/models/Lead";
import { SentEmail } from "@/models/SentEmail";

export type DeliverabilityWindow = {
  total: number;
  delivered: number;
  deliveredRate: number;
  bounced: number;
  complaints: number;
  bounceRate: number;
  complaintRate: number;
};

export type ReplyBreakdown = {
  label: string;
  sent: number;
  replies: number;
  replyRate: number;
};

async function getDeliverabilitySince(since: Date): Promise<DeliverabilityWindow> {
  const [summary] = await SentEmail.aggregate([
    {
      $match: {
        sentAt: { $gte: since },
        status: { $in: ["sent", "delivered", "bounced", "complained"] },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        delivered: {
          $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] },
        },
        bounced: { $sum: { $cond: [{ $eq: ["$status", "bounced"] }, 1, 0] } },
        complaints: {
          $sum: { $cond: [{ $eq: ["$status", "complained"] }, 1, 0] },
        },
      },
    },
  ]);
  const total = summary?.total ?? 0;
  const bounced = summary?.bounced ?? 0;
  const complaints = summary?.complaints ?? 0;
  return {
    total,
    delivered: summary?.delivered ?? 0,
    deliveredRate: total ? (summary?.delivered ?? 0) / total : 0,
    bounced,
    complaints,
    bounceRate: total ? bounced / total : 0,
    complaintRate: total ? complaints / total : 0,
  };
}

async function getReplyBreakdown(field: "niche" | "country"): Promise<ReplyBreakdown[]> {
  const labelField = field === "niche" ? "$lead.niche" : "$lead.country";
  const rows = await SentEmail.aggregate([
    {
      $match: {
        sequenceStep: 0,
        sentAt: { $exists: true },
        status: { $in: ["sent", "delivered", "bounced", "complained"] },
      },
    },
    {
      $lookup: {
        from: Lead.collection.name,
        localField: "leadId",
        foreignField: "_id",
        as: "lead",
      },
    },
    { $unwind: "$lead" },
    {
      $group: {
        _id: { $ifNull: [labelField, "Other"] },
        sent: { $sum: 1 },
        replies: {
          $sum: {
            $cond: [{ $ne: [{ $ifNull: ["$repliedAt", null] }, null] }, 1, 0],
          },
        },
      },
    },
    { $sort: { sent: -1, _id: 1 } },
    { $limit: 5 },
  ]);
  return rows.map((row) => ({
    label: String(row._id || "Other"),
    sent: row.sent as number,
    replies: row.replies as number,
    replyRate: row.sent ? row.replies / row.sent : 0,
  }));
}

export async function getDashboardAnalytics(now = new Date()) {
  const [statusRows, health7Days, health30Days, byNiche, byCountry] = await Promise.all([
    Lead.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    getDeliverabilitySince(new Date(now.getTime() - 7 * 86_400_000)),
    getDeliverabilitySince(new Date(now.getTime() - 30 * 86_400_000)),
    getReplyBreakdown("niche"),
    getReplyBreakdown("country"),
  ]);
  const counts = new Map<string, number>(
    statusRows.map((row) => [String(row._id), Number(row.count)] as [string, number]),
  );
  const statusCounts = Object.fromEntries(
    LEAD_STATUSES.map((status) => [status, counts.get(status) ?? 0]),
  ) as Record<LeadStatus, number>;
  return { statusCounts, health7Days, health30Days, byNiche, byCountry };
}
