import type { Metadata } from "next";
import { connection } from "next/server";

import { SuppressionWorkspace } from "@/components/compliance/suppression-workspace";
import { connectToDatabase } from "@/lib/db";
import { Suppression } from "@/models/Suppression";

export const metadata: Metadata = { title: "Suppression list" };

export default async function SuppressionPage() {
  await connection();
  await connectToDatabase();
  const suppressions = await Suppression.find().sort({ addedAt: -1 }).limit(500).lean();

  return (
    <div className="page-stack compliance-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">COMPLIANCE AND SAFETY</p>
          <h1>
            Suppression list<span className="heading-period">.</span>
          </h1>
          <p>Keep opted-out contacts and do-not-contact records out of your outreach.</p>
        </div>
      </div>
      <SuppressionWorkspace
        initialItems={suppressions.map((item) => ({
          _id: item._id.toString(),
          type: item.type,
          value: item.value,
          reason: item.reason,
          addedAt: item.addedAt.toISOString(),
        }))}
      />
    </div>
  );
}
