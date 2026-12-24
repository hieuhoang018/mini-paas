"use client";

import type { UserDto } from "@minipaas/contracts";
import { Folder, GitBranch, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ClusterChip } from "./cluster-chip";
import { useShell } from "./shell-context";
import { ThemeToggle } from "./theme-toggle";
import styles from "./sidebar.module.css";

interface SidebarProps {
  me: UserDto | null;
}

export function Sidebar({ me }: SidebarProps) {
  const pathname = usePathname();
  const { menuOpen, setMenuOpen } = useShell();

  // Close the mobile drawer after navigating.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, setMenuOpen]);

  return (
    <>
      <div
        className={styles.scrim}
        data-open={menuOpen || undefined}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />
      <aside className={styles.sidebar} data-open={menuOpen || undefined} aria-label="Main">
        <div className={styles.brand}>
          <Link href="/" className={styles.logo}>
            <span className={styles.mark} aria-hidden="true">
              M
            </span>
            MiniPaaS
          </Link>
          <button
            type="button"
            className={`button ${styles.close}`}
            data-variant="ghost"
            data-size="icon"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
          >
            <X size={16} />
          </button>
        </div>

        <nav className={styles.nav}>
          <Link
            href="/"
            className={styles.item}
            aria-current={isProjectsPage(pathname) ? "page" : undefined}
          >
            <Folder size={16} aria-hidden="true" />
            Projects
          </Link>
          <Link
            href="/github"
            className={styles.item}
            aria-current={pathname.startsWith("/github") ? "page" : undefined}
          >
            <GitBranch size={16} aria-hidden="true" />
            GitHub
          </Link>
        </nav>

        <div className={styles.foot}>
          <ClusterChip />
          <div className={styles.user}>
            <span className={styles.avatar} aria-hidden="true">
              {(me?.name ?? "?").slice(0, 1).toUpperCase()}
            </span>
            <span className={styles.userText}>
              <span className={styles.userName}>
                Local admin <span className={styles.dev}>Dev mode</span>
              </span>
              <span className={`muted ${styles.userEmail}`}>
                {me ? (me.email ?? me.name) : "Not connected"}
              </span>
            </span>
            <ThemeToggle />
          </div>
        </div>
      </aside>
    </>
  );
}

/** Projects stays highlighted inside a project and its apps. */
const isProjectsPage = (pathname: string) =>
  pathname === "/" || pathname.startsWith("/projects/") || pathname.startsWith("/apps/");
