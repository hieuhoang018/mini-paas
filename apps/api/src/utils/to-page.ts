import type { Page } from "../types/pagination.types.js";

/**
 * Turns `limit + 1` fetched rows into a page: the extra row only signals that more exist.
 * Pair with `take: limit + 1` and `cursor: { id }, skip: 1` in the query.
 */
export function toPage<T extends { id: string }>(rows: T[], limit: number): Page<T> {
  const items = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  return { items, nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null };
}
