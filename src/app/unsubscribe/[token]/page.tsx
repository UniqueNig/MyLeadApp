import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { RouteLoading } from "@/components/ui/route-loading";
import { getUnsubscribeTokenState } from "@/lib/compliance/unsubscribe";
import { connectToDatabase } from "@/lib/db";

type PageProps = { params: Promise<{ token: string }> };

export const metadata: Metadata = {
  title: "Email preferences",
  robots: { index: false, follow: false },
};

export default function UnsubscribePage({ params }: PageProps) {
  return (
    <Suspense fallback={<RouteLoading label="Loading email preferences…" />}>
      <UnsubscribePageContent params={params} />
    </Suspense>
  );
}

async function UnsubscribePageContent({ params }: PageProps) {
  await connection();
  const { token } = await params;
  let result: "active" | "consumed" | "invalid" | "unavailable";

  try {
    await connectToDatabase();
    result = await getUnsubscribeTokenState(token);
  } catch {
    result = "unavailable";
  }

  const success = result === "consumed";
  return (
    <main className="public-unsubscribe-page">
      <section className="public-unsubscribe-card" aria-live="polite">
        <span className={`public-unsubscribe-mark${success ? " is-success" : ""}`}>
          {success
            ? "✓"
            : result === "unavailable"
              ? "…"
              : result === "active"
                ? "✉"
                : "!"}
        </span>
        <p className="eyebrow">FIELDNOTE EMAIL PREFERENCES</p>
        <h1>
          {success
            ? "You’re unsubscribed."
            : result === "active"
              ? "Would you like to opt out?"
              : result === "unavailable"
                ? "We couldn’t finish that yet."
                : "This link is no longer available."}
        </h1>
        <p>
          {success
            ? "Your opt-out has been recorded. This address has been added to the suppression list."
            : result === "active"
              ? "Confirm below and we’ll stop sending outreach to this address."
              : result === "unavailable"
                ? "Please try this link again in a little while."
                : "The opt-out link may be incomplete or invalid. Contact the sender if you still need help."}
        </p>
        {result === "active" ? (
          <form action={`/api/unsubscribe/${token}`} method="post">
            <input type="hidden" name="List-Unsubscribe" value="One-Click" />
            <button className="button-primary" type="submit">
              Confirm unsubscribe
            </button>
          </form>
        ) : null}
      </section>
    </main>
  );
}
