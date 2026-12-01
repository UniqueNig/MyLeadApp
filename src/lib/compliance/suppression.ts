import { domainToASCII } from "node:url";

import type { SuppressionReason, SuppressionType } from "@/models/Suppression";
import { Suppression } from "@/models/Suppression";
import { Lead } from "@/models/Lead";
import { escapeRegex } from "@/lib/leads/normalize";

export function normalizeSuppressionValue(type: SuppressionType, value: string) {
  const normalized = value.trim().toLowerCase();
  if (type === "email") {
    const at = normalized.lastIndexOf("@");
    if (at < 0) return normalized;
    const localPart = normalized.slice(0, at);
    const domain = domainToASCII(normalized.slice(at + 1).replace(/\.$/, ""));
    return `${localPart}@${domain.toLowerCase()}`;
  }

  const withoutWww = normalized.replace(/^www\./, "").replace(/\.$/, "");
  return domainToASCII(withoutWww).toLowerCase();
}

export function emailDomain(email?: string) {
  const at = email?.lastIndexOf("@");
  if (!email || at === undefined || at < 0) return undefined;
  return (
    domainToASCII(
      email
        .slice(at + 1)
        .trim()
        .replace(/\.$/, "")
        .toLowerCase(),
    ).toLowerCase() || undefined
  );
}

const PUBLIC_MAILBOX_DOMAIN =
  /^(?:gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|aol|proton(?:mail)?|fastmail|gmx|yandex|mail|msn)\./;

export function businessSuppressionDomain(lead: { domain?: string; email?: string }) {
  if (lead.domain) return normalizeSuppressionValue("domain", lead.domain);
  const domain = emailDomain(lead.email);
  return domain && !PUBLIC_MAILBOX_DOMAIN.test(domain) ? domain : undefined;
}

export async function addSuppression(input: {
  type: SuppressionType;
  value: string;
  reason: SuppressionReason;
  leadId?: string;
}) {
  const normalizedValue = normalizeSuppressionValue(input.type, input.value);
  const suppression = await Suppression.findOneAndUpdate(
    { type: input.type, normalizedValue },
    {
      $setOnInsert: {
        type: input.type,
        value: normalizedValue,
        normalizedValue,
        reason: input.reason,
        ...(input.leadId ? { leadId: input.leadId } : {}),
        addedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );
  return suppression;
}

export async function findLeadSuppression(input: { email?: string; domain?: string }) {
  const email = input.email?.trim().toLowerCase();
  const domain = input.domain
    ? normalizeSuppressionValue("domain", input.domain)
    : undefined;
  const recipientDomain = emailDomain(email);
  const clauses = [
    ...(email
      ? [
          {
            type: "email" as const,
            normalizedValue: normalizeSuppressionValue("email", email),
          },
        ]
      : []),
    ...[domain, recipientDomain]
      .filter((value): value is string => Boolean(value))
      .map((value) => ({ type: "domain" as const, normalizedValue: value })),
  ];
  if (!clauses.length) return null;
  return Suppression.findOne({ $or: clauses }).lean();
}

export async function applySuppressionToMatchingLeads(input: {
  type: SuppressionType;
  value: string;
  reason: SuppressionReason;
}) {
  const normalizedValue = normalizeSuppressionValue(input.type, input.value);
  const leadFilter =
    input.type === "email"
      ? { email: normalizedValue }
      : {
          $or: [
            { domain: normalizedValue },
            { email: new RegExp(`@${escapeRegex(normalizedValue)}$`, "i") },
          ],
        };
  const status =
    input.reason === "opt_out" || input.reason === "complaint"
      ? "unsubscribed"
      : input.reason === "bounce"
        ? "bounced"
        : undefined;
  await Lead.updateMany(leadFilter, {
    $set: {
      emailStatus: "invalid",
      ...(status ? { status } : {}),
    },
  });
}

export async function isLeadSuppressed(input: { email?: string; domain?: string }) {
  return Boolean(await findLeadSuppression(input));
}
