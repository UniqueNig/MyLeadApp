import type { Metadata } from "next";
import { connection } from "next/server";

import { SuppressionWorkspace } from "@/components/compliance/suppression-workspace";
import { Pagination } from "@/components/ui/pagination";
import { connectToDatabase } from "@/lib/db";
import { PAGE_SIZES, pageWindow, parsePage } from "@/lib/pagination";
import { Suppression } from "@/models/Suppression";

export const metadata: Metadata = { title: "Suppression list" };

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SuppressionPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  await connectToDatabase();
  const total = await Suppression.estimatedDocumentCount();
  const pager = pageWindow(total, parsePage(params.page), PAGE_SIZES.suppression);
  const suppressions = await Suppression.find()
    .sort({ addedAt: -1, _id: -1 })
    .skip(pager.skip)
    .limit(pager.pageSize)
    .lean();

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
        // Remount on page change so the list shows the new page's records.
        key={pager.page}
        initialItems={suppressions.map((item) => ({
          _id: item._id.toString(),
          type: item.type,
          value: item.value,
          reason: item.reason,
          addedAt: item.addedAt.toISOString(),
        }))}
      />
      <Pagination basePath="/suppression" pager={pager} noun="records" />
    </div>
  );
}
