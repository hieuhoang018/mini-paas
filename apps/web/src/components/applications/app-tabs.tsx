"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./app-tabs.module.css";

/** `builds`: GitHub apps get a Builds tab. */
export function AppTabs({ applicationId, builds }: { applicationId: string; builds: boolean }) {
  const pathname = usePathname();
  const base = `/apps/${applicationId}`;
  const tabs = [
    { href: base, label: "Overview", active: pathname === base },
    { href: `${base}/deploys`, label: "Deploys", active: pathname.startsWith(`${base}/deploys`) },
    ...(builds
      ? [{ href: `${base}/builds`, label: "Builds", active: pathname === `${base}/builds` }]
      : []),
    { href: `${base}/logs`, label: "Logs", active: pathname === `${base}/logs` },
    { href: `${base}/settings`, label: "Settings", active: pathname === `${base}/settings` },
  ];
  return (
    <nav className={styles.tabs} aria-label="Application">
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={tab.active ? "page" : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
