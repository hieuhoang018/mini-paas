"use client";

import { fullTime, timeAgo } from "@/lib/format/time";

/** "3 minutes ago", with the exact time on hover. */
export function RelativeTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={fullTime(iso)} suppressHydrationWarning>
      {timeAgo(iso)}
    </time>
  );
}
