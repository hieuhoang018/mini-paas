/**
 * One entry per UTC day from `days - 1` days before `now` up to today, oldest first, with the
 * counts found in `rows` (missing days count zero).
 */
export function fillDays(
  rows: ReadonlyArray<{ date: string; ready: number; failed: number }>,
  now: Date,
  days: number,
): Array<{ date: string; ready: number; failed: number }> {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(today - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    const row = byDate.get(date);
    return { date, ready: row?.ready ?? 0, failed: row?.failed ?? 0 };
  });
}

/** Start of the first UTC day `fillDays` covers. */
export function windowStart(now: Date, days: number): Date {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(today - (days - 1) * 86_400_000);
}
