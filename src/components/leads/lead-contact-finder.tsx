"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { contactSearchLinks, whatsappDigits } from "@/lib/leads/contact-links";
import type { LeadDTO } from "@/lib/leads/serialize";
import { WHATSAPP_STAGE_LABELS } from "@/lib/whatsapp/outreach";

export function LeadContactFinder({ lead }: { lead: LeadDTO }) {
  const router = useRouter();
  const whatsapp = whatsappDigits(lead.phone, lead.country);
  const outreachStage = lead.whatsappOutreach?.stage;
  const [email, setEmail] = useState("");
  // An address given in a WhatsApp reply is recorded against that chat.
  const [sourceUrl, setSourceUrl] = useState(
    outreachStage === "agreed" && whatsapp ? `https://wa.me/${whatsapp}` : "",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  if (lead.email) return null;

  const links = contactSearchLinks(lead);

  async function save() {
    setIsSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/leads/${lead._id}/contact-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, sourceUrl }),
      });
      const result = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) {
        setError(result.error ?? "The email could not be saved.");
        return;
      }
      setMessage(result.message ?? "Email saved.");
      setEmail("");
      setSourceUrl("");
      router.refresh();
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="lead-compliance-card">
      <div>
        <p className="eyebrow">FIND CONTACT DETAILS</p>
        <h2>Look for a published email</h2>
        <p>
          This listing has no email. Check the business’s public pages, then attach an
          address only if you see it published there.
        </p>
      </div>

      <div className="contact-finder-links">
        {links.map((link) => (
          <a
            className="button-quiet"
            href={link.href}
            key={link.key}
            target="_blank"
            rel="noreferrer"
          >
            {link.label} <span aria-hidden="true">↗</span>
          </a>
        ))}
      </div>

      {lead.phone ? (
        <p className="contact-finder-phone">
          Listed phone: <strong>{lead.phone}</strong>
          {whatsapp ? (
            <>
              {" · "}
              <Link href="/whatsapp">
                {outreachStage
                  ? `WhatsApp: ${WHATSAPP_STAGE_LABELS[outreachStage].toLocaleLowerCase("en")}`
                  : "Message from the WhatsApp queue"}{" "}
                →
              </Link>
            </>
          ) : null}
          <br />
          <small>
            {outreachStage === "agreed"
              ? "They agreed on WhatsApp. Add the email they gave you below; the chat link is kept as its source."
              : "The WhatsApp queue prepares a short personal message asking if you may email them."}
          </small>
        </p>
      ) : null}

      <form
        className="lead-permission-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className="form-field">
          <span>Email you found</span>
          <input
            type="email"
            inputMode="email"
            required
            maxLength={254}
            value={email}
            placeholder="clinic@example.com"
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Link to the page where it is published</span>
          <input
            type="url"
            inputMode="url"
            required
            maxLength={2048}
            value={sourceUrl}
            placeholder="https://www.facebook.com/yourclinic/about"
            onChange={(event) => setSourceUrl(event.target.value)}
          />
          <small>
            Facebook About page, Instagram profile, Google Maps listing, or directory
            page. Kept as proof of where the address came from.
          </small>
        </label>
        <div className="lead-compliance-actions">
          <button className="button-primary" type="submit" disabled={isSaving}>
            {isSaving ? "Saving and checking…" : "Save and check email"}
          </button>
        </div>
      </form>

      {message ? (
        <p className="form-success" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
