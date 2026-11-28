"use client";

import { ChevronRight, Menu } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useShell } from "./shell-context";
import styles from "./top-bar.module.css";

export interface Crumb {
  label: string;
  href?: string;
}

/** Sticky 56px header: menu (mobile), breadcrumb, and page-level actions. */
export function TopBar({ crumbs, actions }: { crumbs: Crumb[]; actions?: ReactNode }) {
  const { setMenuOpen } = useShell();
  return (
    <header className={styles.bar}>
      <button
        type="button"
        className={`button ${styles.menu}`}
        data-variant="ghost"
        data-size="icon"
        onClick={() => setMenuOpen(true)}
        aria-label="Open menu"
      >
        <Menu size={18} />
      </button>
      <nav aria-label="Breadcrumb" className={styles.crumbs}>
        <ol>
          {crumbs.map((crumb, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li key={`${crumb.label}-${i}`}>
                {crumb.href && !last ? (
                  <Link href={crumb.href}>{crumb.label}</Link>
                ) : (
                  <span aria-current={last ? "page" : undefined}>{crumb.label}</span>
                )}
                {!last && <ChevronRight size={14} aria-hidden="true" />}
              </li>
            );
          })}
        </ol>
      </nav>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
