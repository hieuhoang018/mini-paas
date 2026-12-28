"use client";

import type { MeDto } from "@minipaas/contracts";
import { Folder, Gauge, GitBranch, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ClusterChip } from "./cluster-chip";
import { useShell } from "./shell-context";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";
import styles from "./sidebar.module.css";

interface SidebarProps {
  me: MeDto | null;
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
          {me?.role === "ADMIN" && (
            <Link
              href="/admin"
              className={styles.item}
              aria-current={pathname.startsWith("/admin") ? "page" : undefined}
            >
              <Gauge size={16} aria-hidden="true" />
              Overview
            </Link>
          )}
          {me?.role === "ADMIN" && (
            <Link
              href="/users"
              className={styles.item}
              aria-current={pathname.startsWith("/users") ? "page" : undefined}
            >
              <Users size={16} aria-hidden="true" />
              Users
            </Link>
          )}
        </nav>

        <div className={styles.foot}>
          <ClusterChip />
          <div className={styles.account}>
            <UserMenu me={me} />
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
