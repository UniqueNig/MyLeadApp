import Link from "next/link";

import type { PageWindow } from "@/lib/pagination";

type PaginationProps = {
  basePath: string;
  pager: PageWindow;
  /** Other query values to keep (filters, search). Empty values are dropped. */
  params?: Record<string, string | undefined>;
  /** Query key for the page number, for pages with more than one list. */
  pageParam?: string;
  noun?: string;
};

function pageNumbers(page: number, totalPages: number) {
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages]
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);
  const withGaps: (number | "gap")[] = [];
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1) withGaps.push("gap");
    withGaps.push(n);
  });
  return withGaps;
}

export function Pagination({
  basePath,
  pager,
  params = {},
  pageParam = "page",
  noun = "results",
}: PaginationProps) {
  if (pager.total === 0) return null;
  const { page, totalPages, pageSize, total } = pager;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);

  const href = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) query.set(key, value);
    }
    if (target > 1) query.set(pageParam, String(target));
    const text = query.toString();
    return text ? `${basePath}?${text}` : basePath;
  };

  return (
    <nav className="pagination" aria-label={`${noun} pages`}>
      <p>
        Showing <strong>{first}</strong>–<strong>{last}</strong> of{" "}
        <strong>{total}</strong> {noun}
      </p>
      {totalPages > 1 ? (
        <div className="pagination-links">
          {page > 1 ? (
            <Link href={href(page - 1)} rel="prev">
              ← Previous
            </Link>
          ) : (
            <span aria-disabled="true">← Previous</span>
          )}
          {pageNumbers(page, totalPages).map((item, index) =>
            item === "gap" ? (
              <span className="pagination-gap" key={`gap-${index}`}>
                …
              </span>
            ) : item === page ? (
              <span className="pagination-current" aria-current="page" key={item}>
                {item}
              </span>
            ) : (
              <Link href={href(item)} key={item}>
                {item}
              </Link>
            ),
          )}
          {page < totalPages ? (
            <Link href={href(page + 1)} rel="next">
              Next →
            </Link>
          ) : (
            <span aria-disabled="true">Next →</span>
          )}
        </div>
      ) : null}
    </nav>
  );
}
