"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const MAX_PER_RUN = 25;

type EnrichResponse = { lead?: { email?: string }; error?: string };

/** Researches the listed leads' websites one at a time, looking for published emails. */
export function BulkResearch({ leadIds }: { leadIds: string[] }) {
  const router = useRouter();
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, found: 0, failed: 0 });
  const [finished, setFinished] = useState(false);
  const batch = leadIds.slice(0, MAX_PER_RUN);

  async function run() {
    setIsRunning(true);
    setFinished(false);
    const tally = { done: 0, found: 0, failed: 0 };
    setProgress({ ...tally });
    for (const id of batch) {
      try {
        const response = await fetch(`/api/leads/${id}/enrich`, { method: "POST" });
        const result = (await response.json()) as EnrichResponse;
        if (!response.ok) tally.failed += 1;
        else if (result.lead?.email) tally.found += 1;
      } catch {
        tally.failed += 1;
      }
      tally.done += 1;
      setProgress({ ...tally });
    }
    setIsRunning(false);
    setFinished(true);
    router.refresh();
  }

  if (!batch.length) return null;

  return (
    <div className="bulk-research" role="status" aria-live="polite">
      <button
        className="button-primary"
        type="button"
        disabled={isRunning}
        onClick={() => void run()}
      >
        {isRunning
          ? `Researching ${progress.done + 1} of ${batch.length}…`
          : `Research ${batch.length} website${batch.length === 1 ? "" : "s"} for emails`}
      </button>
      {finished ? (
        <p>
          Checked {progress.done}: found an email on {progress.found}
          {progress.failed ? `, ${progress.failed} site(s) blocked or offline` : ""}.
          {progress.found ? " Those leads now show their email and source page." : ""}
        </p>
      ) : (
        <p>
          Checks each site’s home, contact, and about pages, respecting robots.txt.
          {leadIds.length > MAX_PER_RUN ? ` Runs ${MAX_PER_RUN} at a time.` : ""}
        </p>
      )}
    </div>
  );
}
