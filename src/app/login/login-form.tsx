"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(result.error ?? "Sign in could not be completed.");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <label htmlFor="password">Owner password</label>
      <div className="password-field">
        <input
          id="password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter your password"
          required
          maxLength={200}
          autoFocus
          aria-describedby={error ? "login-error" : undefined}
        />
        <button
          className="password-visibility"
          type="button"
          onClick={() => setShowPassword((current) => !current)}
          aria-label={showPassword ? "Hide password" : "Show password"}
        >
          {showPassword ? "Hide" : "Show"}
        </button>
      </div>

      {error ? (
        <p className="login-error" id="login-error" role="alert">
          <span aria-hidden="true">!</span>
          {error}
        </p>
      ) : null}

      <button className="login-submit" type="submit" disabled={isSubmitting || !password}>
        {isSubmitting ? "Signing in…" : "Sign in"}
        {!isSubmitting ? <span aria-hidden="true">→</span> : null}
      </button>
    </form>
  );
}
