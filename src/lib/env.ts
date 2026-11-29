import { z } from "zod";

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

const optionalText = z.preprocess(emptyToUndefined, z.string().trim().min(1).optional());
const optionalSecret = z.preprocess(emptyToUndefined, z.string().min(32).optional());
const optionalUrl = z.preprocess(emptyToUndefined, z.string().url().optional());
const optionalEmail = z.preprocess(emptyToUndefined, z.string().email().optional());

const envSchema = z.object({
  MONGODB_URI: optionalText,
  AUTH_PASSWORD_HASH: optionalText,
  SESSION_SECRET: optionalSecret,
  CRON_SECRET: optionalSecret,
  RESEND_API_KEY: optionalText,
  RESEND_WEBHOOK_SECRET: optionalSecret,
  RESEND_FROM_EMAIL: optionalText,
  REPLY_TO_EMAIL: optionalText,
  AI_PROVIDER: z.enum(["template", "gemini", "anthropic"]).optional(),
  AI_API_KEY: optionalText,
  AI_MODEL: optionalText,
  GOOGLE_PLACES_API_KEY: optionalText,
  OSM_NOMINATIM_URL: optionalUrl,
  OSM_OVERPASS_URL: optionalUrl,
  EMAIL_VERIFICATION_API_KEY: optionalText,
  APP_BASE_URL: optionalUrl,
  OWNER_NOTIFY_EMAIL: optionalEmail,
});

export type AppEnv = z.infer<typeof envSchema>;

/** Parse environment configuration at the point it is needed, not at build time. */
export function getAppEnv(): AppEnv {
  return envSchema.parse(process.env);
}
