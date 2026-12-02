// HTML email templates. Pure functions with no imports, so they can be previewed
// and tested on their own.
//
// Outreach emails use a light, personal layout: a one-to-one note reads better
// and lands in the inbox more reliably than a heavily designed newsletter.
// The plain-text version is always sent alongside. No images, no tracking.

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const URL_PATTERN = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)])/g;

function linkify(escaped: string, color: string) {
  return escaped.replace(
    URL_PATTERN,
    (url) =>
      `<a href="${url}" style="color:${color};text-decoration:underline;word-break:break-all;">${url}</a>`,
  );
}

function paragraphsToHtml(text: string, style: string, linkColor: string) {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(
      (paragraph) =>
        `<p style="${style}">${linkify(escapeHtml(paragraph), linkColor).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
}

const OUTREACH = {
  ink: "#1d2b26",
  muted: "#68766f",
  line: "#e6ebe7",
  accent: "#2f8068",
  accentDeep: "#1b5947",
  page: "#f5f7f5",
  font: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
};

export type OutreachSender = {
  name: string;
  role: string;
  portfolioUrl: string;
  postalAddress: string;
};

/**
 * Split a finished draft body into the message, signature, and compliance
 * footer. Drafts end with: name, role, portfolio, a blank line, the opt-out
 * line, the unsubscribe link, and the postal address. If the owner edited
 * that structure away, the whole body is treated as the message.
 */
function splitOutreachBody(body: string, sender: OutreachSender) {
  const normalized = body.replace(/\r\n/g, "\n");
  const marker = `\n\n${sender.name}\n`;
  const at = normalized.lastIndexOf(marker);
  if (!sender.name || at < 0) return { message: normalized, footer: "" };
  const message = normalized.slice(0, at);
  const rest = normalized.slice(at + 2);
  const footerStart = rest.indexOf("\n\n");
  return { message, footer: footerStart >= 0 ? rest.slice(footerStart + 2) : "" };
}

export function renderOutreachEmailHtml(input: {
  subject: string;
  body: string;
  sender: OutreachSender;
  unsubscribeUrl: string;
}) {
  const { sender } = input;
  const { message, footer } = splitOutreachBody(input.body, sender);
  const firstLine =
    message
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line && !/^(hello|hi|dear)\b/i.test(line)) ?? "";

  const paragraphStyle = `margin:0 0 16px;font-family:${OUTREACH.font};font-size:15px;line-height:24px;color:${OUTREACH.ink};`;
  const footerLines = footer
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const unsubscribe = line.match(/^Unsubscribe in one click:\s*(\S+)$/i);
      if (unsubscribe) {
        return `<a href="${escapeHtml(unsubscribe[1])}" style="color:${OUTREACH.muted};text-decoration:underline;">Unsubscribe in one click</a>`;
      }
      return escapeHtml(line);
    })
    .join("<br>");

  const portfolio = sender.portfolioUrl
    ? `<a href="${escapeHtml(sender.portfolioUrl)}" style="color:${OUTREACH.accent};font-weight:600;text-decoration:none;">${escapeHtml(sender.portfolioUrl.replace(/^https?:\/\//, "").replace(/\/$/, ""))} &rarr;</a>`
    : "";

  const signature = footer
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 0;">
        <tr>
          <td style="width:3px;background:${OUTREACH.accent};border-radius:2px;"></td>
          <td style="padding:2px 0 2px 12px;font-family:${OUTREACH.font};">
            <div style="font-size:15px;font-weight:700;color:${OUTREACH.ink};line-height:22px;">${escapeHtml(sender.name)}</div>
            <div style="font-size:13px;color:${OUTREACH.muted};line-height:20px;">${escapeHtml(sender.role)}</div>
            ${portfolio ? `<div style="font-size:13px;line-height:22px;padding-top:2px;">${portfolio}</div>` : ""}
          </td>
        </tr>
      </table>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${escapeHtml(input.subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:${OUTREACH.page};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(firstLine.slice(0, 140))}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${OUTREACH.page};padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid ${OUTREACH.line};border-radius:14px;">
          <tr><td style="height:4px;background:${OUTREACH.accent};border-radius:14px 14px 0 0;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="padding:30px 32px 26px;">
            ${paragraphsToHtml(
              // Drafts put each paragraph on its own line; give each its own block.
              message.replace(/\n+/g, "\n\n"),
              paragraphStyle,
              OUTREACH.accent,
            )}
            ${signature}
          </td></tr>
          ${
            footerLines
              ? `<tr><td style="padding:16px 32px 22px;border-top:1px solid ${OUTREACH.line};font-family:${OUTREACH.font};font-size:12px;line-height:19px;color:${OUTREACH.muted};">${footerLines}</td></tr>`
              : ""
          }
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

const BRAND = {
  page: "#101815",
  card: "#121b18",
  panel: "#192420",
  line: "#2b3a33",
  text: "#f0f5f2",
  soft: "#c7d2cc",
  muted: "#aab9b1",
  accent: "#80c2a7",
  button: "#28634f",
  font: "'Bricolage Grotesque','Trebuchet MS',Arial,sans-serif",
};

/** The owner-facing notice when a prospect replies, in the Fieldnote theme. */
export function renderReplyNotificationHtml(input: {
  companyName?: string;
  fromAddress: string;
  subject: string;
  body: string;
  receivedAt: Date;
  leadUrl?: string;
}) {
  const who = input.companyName ?? input.fromAddress;
  const when = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(input.receivedAt);
  const row = (label: string, value: string, last = false) =>
    `<tr>
      <td style="padding:10px 0;${last ? "" : `border-bottom:1px solid ${BRAND.line};`}font-family:${BRAND.font};color:${BRAND.muted};font-size:12px;width:90px;vertical-align:top;">${label}</td>
      <td style="padding:10px 0;${last ? "" : `border-bottom:1px solid ${BRAND.line};`}font-family:${BRAND.font};color:${BRAND.text};font-size:13px;font-weight:600;word-break:break-word;">${value}</td>
    </tr>`;
  const bodyHtml = input.body.trim()
    ? paragraphsToHtml(
        input.body,
        `margin:0 0 12px;font-family:${BRAND.font};font-size:14px;line-height:22px;color:${BRAND.text};`,
        BRAND.accent,
      )
    : `<p style="margin:0;font-family:${BRAND.font};font-size:13px;color:${BRAND.muted};">The reply had no readable text. Open it in Resend &rarr; Emails &rarr; Receiving.</p>`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="dark">
    <title>New reply from ${escapeHtml(who)}</title>
  </head>
  <body style="margin:0;background:${BRAND.page};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(input.body.trim().slice(0, 120))}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${BRAND.page};padding:28px 12px;">
      <tr><td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:${BRAND.card};border:1px solid ${BRAND.line};border-radius:18px;">
          <tr><td style="padding:22px 26px 18px;border-bottom:1px solid ${BRAND.line};">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
              <td>
                <table role="presentation" cellspacing="0" cellpadding="0"><tr>
                  <td width="30" height="30" align="center" style="width:30px;height:30px;background:#e4f0e8;border-radius:9px;color:#347b5e;font-family:Arial,sans-serif;font-size:14px;font-weight:700;letter-spacing:-2px;">|||</td>
                  <td style="padding-left:9px;color:${BRAND.text};font-family:${BRAND.font};font-size:18px;font-weight:700;letter-spacing:-.5px;">fieldnote</td>
                </tr></table>
              </td>
              <td align="right" style="color:${BRAND.accent};font-family:${BRAND.font};font-size:10px;font-weight:700;letter-spacing:1.3px;">NEW REPLY</td>
            </tr></table>
          </td></tr>
          <tr><td style="padding:26px 26px 6px;">
            <div style="color:${BRAND.accent};font-family:${BRAND.font};font-size:11px;font-weight:700;letter-spacing:1.5px;">A CONVERSATION STARTED</div>
            <h1 style="margin:7px 0 4px;color:${BRAND.text};font-family:${BRAND.font};font-size:24px;line-height:30px;font-weight:700;letter-spacing:-.6px;">${escapeHtml(who)} replied.</h1>
            <p style="margin:0;color:${BRAND.muted};font-family:${BRAND.font};font-size:13px;line-height:20px;">Received ${escapeHtml(when)}. Follow-ups to them have been stopped.</p>
          </td></tr>
          <tr><td style="padding:14px 26px 4px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              ${row("From", escapeHtml(input.fromAddress))}
              ${row("Subject", escapeHtml(input.subject || "(no subject)"), true)}
            </table>
          </td></tr>
          <tr><td style="padding:14px 26px 6px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${BRAND.panel};border:1px solid ${BRAND.line};border-left:3px solid ${BRAND.accent};border-radius:12px;">
              <tr><td style="padding:16px 18px 6px;">
                <div style="color:${BRAND.accent};font-family:${BRAND.font};font-size:10px;font-weight:700;letter-spacing:1.2px;padding-bottom:8px;">THEIR MESSAGE</div>
                ${bodyHtml}
              </td></tr>
            </table>
          </td></tr>
          <tr><td style="padding:18px 26px 8px;">
            <p style="margin:0;color:${BRAND.soft};font-family:${BRAND.font};font-size:13px;line-height:20px;">Just hit <strong style="color:${BRAND.text};">Reply</strong> to answer ${escapeHtml(who)} directly. Your reply goes straight to them.</p>
          </td></tr>
          ${
            input.leadUrl
              ? `<tr><td align="left" style="padding:12px 26px 24px;">
                  <a href="${escapeHtml(input.leadUrl)}" style="display:inline-block;background:${BRAND.button};border:1px solid #43866c;border-radius:10px;color:#ffffff;font-family:${BRAND.font};font-size:14px;font-weight:700;padding:12px 18px;text-decoration:none;">Open the lead in Fieldnote &rarr;</a>
                </td></tr>`
              : `<tr><td style="padding:4px 26px 20px;"></td></tr>`
          }
          <tr><td style="padding:16px 26px 20px;border-top:1px solid ${BRAND.line};">
            <p style="margin:0;color:#83938b;font-family:${BRAND.font};font-size:11px;line-height:17px;">A private workspace update from Fieldnote.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}
