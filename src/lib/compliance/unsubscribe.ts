import { createHash, randomBytes } from "node:crypto";

import {
  addSuppression,
  applySuppressionToMatchingLeads,
  businessSuppressionDomain,
} from "@/lib/compliance/suppression";
import { Lead } from "@/models/Lead";
import { UnsubscribeToken } from "@/models/UnsubscribeToken";
import type { LeadDocument } from "@/models/Lead";

export type UnsubscribeResult = "complete" | "already_complete" | "invalid";
export type UnsubscribeTokenState = "active" | "consumed" | "invalid";

export async function getUnsubscribeTokenState(
  token: string,
): Promise<UnsubscribeTokenState> {
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return "invalid";
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const tokenDocument = await UnsubscribeToken.findOne({ tokenHash });
  if (!tokenDocument) return "invalid";
  return tokenDocument.consumedAt ? "consumed" : "active";
}

export async function issueUnsubscribeToken(
  lead: Pick<LeadDocument, "_id" | "email" | "domain">,
  baseUrl: string,
) {
  if (!lead.email)
    throw new Error("An email address is required to create an opt-out link.");
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const document = await UnsubscribeToken.create({
    tokenHash,
    leadId: lead._id,
    email: lead.email,
    domain: lead.domain,
  });
  try {
    return {
      url: new URL(`/unsubscribe/${token}`, baseUrl).toString(),
      tokenId: document._id,
    };
  } catch (error) {
    await UnsubscribeToken.deleteOne({ _id: document._id });
    throw error;
  }
}

export async function applyUnsubscribeToken(token: string): Promise<UnsubscribeResult> {
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return "invalid";

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const tokenDocument = await UnsubscribeToken.findOne({ tokenHash });
  if (!tokenDocument) return "invalid";

  const lead = await Lead.findById(tokenDocument.leadId);
  if (!lead || !tokenDocument.email) return "invalid";

  const email = tokenDocument.email.toLowerCase();
  const businessDomain = businessSuppressionDomain({
    domain: tokenDocument.domain,
    email,
  });

  await addSuppression({
    type: "email",
    value: email,
    reason: "opt_out",
    leadId: lead._id.toString(),
  });
  if (businessDomain) {
    await addSuppression({
      type: "domain",
      value: businessDomain,
      reason: "opt_out",
      leadId: lead._id.toString(),
    });
    await applySuppressionToMatchingLeads({
      type: "domain",
      value: businessDomain,
      reason: "opt_out",
    });
  }
  await applySuppressionToMatchingLeads({
    type: "email",
    value: email,
    reason: "opt_out",
  });

  const alreadyComplete = Boolean(tokenDocument.consumedAt);
  if (!tokenDocument.consumedAt) {
    tokenDocument.consumedAt = new Date();
    await tokenDocument.save();
  }
  return alreadyComplete ? "already_complete" : "complete";
}
