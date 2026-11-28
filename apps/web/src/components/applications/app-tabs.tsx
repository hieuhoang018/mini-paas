"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./app-tabs.module.css";

export function AppTabs({ applicationId }: { applicationId: string }) {
  const pathname = usePathname();
  const base = `/apps/${applicationId}`;
  const tabs = [
    { href: base, label: "Overview", active: pathname === base },
    { href: `${base}/deploys`, label: "Deploys", active: pathname.startsWith(`${base}/deploys`) },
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
