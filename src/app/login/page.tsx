import { redirect } from "next/navigation";
import { Suspense } from "react";

import { LoginForm } from "@/app/login/login-form";
import { RouteLoading } from "@/components/ui/route-loading";
import { hasSession } from "@/lib/auth/session";

export default function LoginPage() {
  return (
    <Suspense fallback={<RouteLoading label="Checking your session…" />}>
      <LoginPageContent />
    </Suspense>
  );
}

async function LoginPageContent() {
  if (await hasSession()) redirect("/");

  return (
    <main className="login-page">
      <section className="login-brand-panel" aria-label="Lead outreach workspace">
        <div className="brand-lockup brand-lockup-light">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>fieldnote</span>
        </div>

        <div className="login-brand-copy">
          <div className="eyebrow eyebrow-light">
            <span className="status-dot" />
            YOUR PRIVATE OUTREACH DESK
          </div>
          <h1>Good outreach starts with paying attention.</h1>
          <p>
            Find the right businesses, make a thoughtful introduction, and keep every
            message in your hands before it goes out.
          </p>
        </div>

        <div className="login-quote">
          <div className="quote-stars" aria-hidden="true">
            ✳ ✳ ✳
          </div>
          <p>Built for a calm, considered 10 minutes each day.</p>
        </div>
      </section>

      <section className="login-form-panel">
        <div className="login-form-wrap">
          <div className="brand-lockup brand-lockup-mobile">
            <span className="brand-mark" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>fieldnote</span>
          </div>

          <div className="login-heading">
            <p className="eyebrow">WELCOME BACK</p>
            <h2>Sign in to your workspace</h2>
            <p>Enter your owner password to pick up where you left off.</p>
          </div>

          <LoginForm />

          <p className="login-privacy">
            <span aria-hidden="true">⌑</span>
            Private by design. Only you can access this workspace.
          </p>
        </div>

        <footer className="login-footer">
          Thoughtful outreach, one introduction at a time.
        </footer>
      </section>
    </main>
  );
}
