import { resolve4, resolve6, resolveMx } from "node:dns/promises";
import { isIP } from "node:net";
import { domainToASCII } from "node:url";
import { z } from "zod";

const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "20minutemail.com",
  "33mail.com",
  "dispostable.com",
  "emailondeck.com",
  "fakeinbox.com",
  "getnada.com",
  "guerrillamail.com",
  "guerrillamail.de",
  "guerrillamail.net",
  "guerrillamail.org",
  "maildrop.cc",
  "mailinator.com",
  "mailinator.net",
  "mailnesia.com",
  "mintemail.com",
  "mohmal.com",
  "sharklasers.com",
  "tempmail.com",
  "temp-mail.org",
  "throwawaymail.com",
  "trashmail.com",
  "yopmail.com",
  "yopmail.fr",
]);

export type EmailVerification = {
  status: "valid" | "risky" | "invalid";
  reason: "syntax" | "disposable" | "no_mail_route" | "dns_error" | "checks_passed";
  message: string;
};

function hasMailRouteError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    ["ENODATA", "ENOTFOUND", "ENOTIMP"].includes(
      String((error as { code?: unknown }).code),
    )
  );
}

async function hasImplicitMailRoute(domain: string) {
  try {
    if ((await resolve4(domain)).length > 0) return true;
  } catch (error) {
    if (!hasMailRouteError(error)) throw error;
  }
  try {
    return (await resolve6(domain)).length > 0;
  } catch (error) {
    if (!hasMailRouteError(error)) throw error;
  }
  return false;
}

export async function verifyEmailAddress(value: string): Promise<EmailVerification> {
  const email = value.trim().toLowerCase();
  const syntax = z.string().max(254).email().safeParse(email);
  if (!syntax.success) {
    return {
      status: "invalid",
      reason: "syntax",
      message: "This address does not have a valid email format.",
    };
  }

  const at = email.lastIndexOf("@");
  const domain = domainToASCII(
    email
      .slice(at + 1)
      .replace(/\.$/, "")
      .toLowerCase(),
  );
  const labels = domain.split(".");
  const finalLabel = labels[labels.length - 1] ?? "";
  if (
    !domain ||
    domain.length > 253 ||
    !domain.includes(".") ||
    isIP(domain) ||
    domain === "localhost" ||
    [".local", ".internal", ".test", ".invalid", ".example", ".localhost"].some(
      (suffix) => domain.endsWith(suffix),
    ) ||
    !/[a-z]/.test(finalLabel) ||
    labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  ) {
    return {
      status: "invalid",
      reason: "syntax",
      message: "Use an email address on a public domain.",
    };
  }

  const isDisposable = [...DISPOSABLE_DOMAINS].some(
    (disposable) => domain === disposable || domain.endsWith(`.${disposable}`),
  );
  if (isDisposable) {
    return {
      status: "risky",
      reason: "disposable",
      message: "This address uses a known temporary email domain.",
    };
  }

  try {
    let records: Awaited<ReturnType<typeof resolveMx>>;
    try {
      records = await resolveMx(domain);
    } catch (error) {
      if (!hasMailRouteError(error)) throw error;
      const hasRoute = await hasImplicitMailRoute(domain);
      return hasRoute
        ? {
            status: "valid",
            reason: "checks_passed",
            message:
              "Address format and domain routing checks passed. The mailbox itself was not confirmed.",
          }
        : {
            status: "invalid",
            reason: "no_mail_route",
            message: "This domain does not advertise a route for email.",
          };
    }
    if (records.some((record) => record.exchange === ".")) {
      return {
        status: "invalid",
        reason: "no_mail_route",
        message: "This domain explicitly does not accept email.",
      };
    }
    if (!records.length) {
      const hasRoute = await hasImplicitMailRoute(domain);
      return hasRoute
        ? {
            status: "valid",
            reason: "checks_passed",
            message:
              "Address format and domain routing checks passed. The mailbox itself was not confirmed.",
          }
        : {
            status: "invalid",
            reason: "no_mail_route",
            message: "This domain does not advertise a route for email.",
          };
    }
    return {
      status: "valid",
      reason: "checks_passed",
      message:
        "Address format and domain routing checks passed. The mailbox itself was not confirmed.",
    };
  } catch (error) {
    if (hasMailRouteError(error)) {
      return {
        status: "invalid",
        reason: "no_mail_route",
        message: "This domain does not appear to accept email.",
      };
    }
    return {
      status: "risky",
      reason: "dns_error",
      message: "The domain could not be checked right now. Try again later.",
    };
  }
}
