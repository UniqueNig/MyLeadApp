import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyResendWebhookSignature(input: {
  secret: string;
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  rawBody: string;
  now?: Date;
}) {
  if (!input.id || !input.timestamp || !input.signature) return false;
  const timestamp = Number(input.timestamp);
  if (!Number.isInteger(timestamp)) return false;
  const ageSeconds = Math.abs(
    Math.floor((input.now ?? new Date()).getTime() / 1000) - timestamp,
  );
  if (ageSeconds > 5 * 60) return false;

  let key: Buffer;
  try {
    const encoded = input.secret.replace(/^whsec_/, "");
    key = Buffer.from(encoded, "base64");
    if (!key.length) return false;
  } catch {
    return false;
  }
  const expected = createHmac("sha256", key)
    .update(`${input.id}.${input.timestamp}.${input.rawBody}`)
    .digest();
  const signatures = input.signature.split(" ").flatMap((item) => {
    const [version, value] = item.split(",", 2);
    if (version !== "v1" || !value) return [];
    try {
      return [Buffer.from(value, "base64")];
    } catch {
      return [];
    }
  });
  return signatures.some(
    (signature) =>
      signature.length === expected.length && timingSafeEqual(signature, expected),
  );
}
