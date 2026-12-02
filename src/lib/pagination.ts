// Shared offset pagination for list pages and API routes.

export const PAGE_SIZES = {
  leads: 25,
  sent: 25,
  suppression: 50,
  whatsapp: 20,
  api: 50,
} as const;

/** Parse a ?page= value; anything invalid becomes page 1. */
export function parsePage(value: string | string[] | null | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(page) && page >= 1 ? Math.min(page, 10_000) : 1;
}

/** Clamp the requested page to what exists and work out the query offset. */
export function pageWindow(total: number, requestedPage: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  return { page, totalPages, skip: (page - 1) * pageSize, pageSize, total };
}

export type PageWindow = ReturnType<typeof pageWindow>;
