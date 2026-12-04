import type { AppEnv } from "@/lib/env";

export class ResendSendError extends Error {
  retryable: boolean;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    options: { retryable: boolean; retryAfterSeconds?: number },
  ) {
    super(message);
    this.name = "ResendSendError";
    this.retryable = options.retryable;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

/**
 * Show the owner as the sender ("Emmanuel Faniyi <hello@domain>") instead of
 * the app name configured on the server. A personal sender gets more replies.
 */
export function personalSender(configuredFrom: string, senderName?: string) {
  const address =
    configuredFrom.match(/<([^<>]+)>/)?.[1]?.trim() ?? configuredFrom.trim();
  const name = senderName?.replace(/[<>"\r\n]/g, "").trim();
  return name ? `${name} <${address}>` : configuredFrom;
}

export async function sendWithResend(input: {
  env: AppEnv;
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  html?: string;
  unsubscribeUrl: string;
  draftId: string;
  leadId: string;
  sequenceStep: number;
}) {
  if (!input.env.RESEND_API_KEY) {
    throw new ResendSendError("Resend API key is not configured.", { retryable: false });
  }

  let oneClickUnsubscribeUrl: string;
  try {
    const unsubscribeUrl = new URL(input.unsubscribeUrl);
    const token = unsubscribeUrl.pathname.match(
      /\/unsubscribe\/([A-Za-z0-9_-]{40,50})$/,
    )?.[1];
    if (!token) throw new Error("Invalid unsubscribe token.");
    oneClickUnsubscribeUrl = new URL(
      `/api/unsubscribe/${token}`,
      unsubscribeUrl.origin,
    ).toString();
  } catch {
    throw new ResendSendError("The unsubscribe URL is invalid.", { retryable: false });
  }

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key":
          input.sequenceStep === 0
            ? `fieldnote-initial-${input.draftId}`
            : `fieldnote-followup-${input.sequenceStep}-${input.draftId}`,
      },
      body: JSON.stringify({
        from: input.from,
        to: [input.to],
        reply_to: input.replyTo,
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
        headers: {
          "List-Unsubscribe": `<${oneClickUnsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: [
          { name: "fieldnote_draft", value: input.draftId },
          { name: "fieldnote_lead", value: input.leadId },
          { name: "fieldnote_step", value: String(input.sequenceStep) },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    throw new ResendSendError("The email provider could not be reached.", {
      retryable: true,
    });
  }

  const result = (await response.json().catch(() => null)) as {
    id?: string;
    name?: string;
    message?: string;
  } | null;
  if (!response.ok) {
    const retryAfter = Number(response.headers.get("retry-after"));
    const retryable =
      response.status === 429 ||
      response.status >= 500 ||
      (response.status === 409 && result?.name === "concurrent_idempotent_requests");
    throw new ResendSendError(
      retryable
        ? "Resend is temporarily busy. The same email will be retried safely."
        : "Resend rejected the email. Check the sender domain and provider configuration.",
      {
        retryable,
        ...(Number.isFinite(retryAfter) && retryAfter > 0
          ? { retryAfterSeconds: retryAfter }
          : {}),
      },
    );
  }
  if (!result?.id) {
    throw new ResendSendError(
      "Resend did not return an email ID; the request will be retried safely.",
      {
        retryable: true,
      },
    );
  }
  return { resendId: result.id };
}
