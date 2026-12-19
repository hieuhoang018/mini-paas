"use client";

import type { ApplicationDto, ProjectDto, UserDto } from "@minipaas/contracts";
import { Box, Folder, GitBranch, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { listApplications } from "@/lib/api/applications";
import { applicationStatus } from "@/lib/format/status";
import { ClusterChip } from "./cluster-chip";
import { useShell } from "./shell-context";
import { ThemeToggle } from "./theme-toggle";
import styles from "./sidebar.module.css";

interface SidebarProps {
  me: UserDto | null;
  projects: ProjectDto[];
}

export function Sidebar({ me, projects }: SidebarProps) {
  const pathname = usePathname();
  const { menuOpen, setMenuOpen, activeProjectId } = useShell();
  const [apps, setApps] = useState<{ projectId: string; items: ApplicationDto[] } | null>(null);

  // List the active project's apps under it (refetched when the page changes).
  useEffect(() => {
    if (!activeProjectId) return;
    let cancelled = false;
    listApplications(activeProjectId)
      .then((res) => !cancelled && setApps({ projectId: activeProjectId, items: res.items }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, pathname]);

  // Close the mobile drawer after navigating.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, setMenuOpen]);

  const projectApps = apps && apps.projectId === activeProjectId ? apps.items : [];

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
            aria-current={pathname === "/" ? "page" : undefined}
          >
            <Folder size={16} aria-hidden="true" />
            Projects
          </Link>
          {projects.length > 0 && (
            <ul className={styles.tree}>
              {projects.map((project) => {
                const active = project.id === activeProjectId;
                const href = `/projects/${project.id}`;
                return (
                  <li key={project.id}>
                    <Link
                      href={href}
                      className={styles.treeItem}
                      aria-current={pathname === href ? "page" : undefined}
                      data-active={active || undefined}
                    >
                      {project.name}
                    </Link>
                    {active && projectApps.length > 0 && (
                      <ul className={styles.tree}>
                        {projectApps.map((app) => {
                          const appHref = `/apps/${app.id}`;
                          return (
                            <li key={app.id}>
                              <Link
                                href={appHref}
                                className={styles.treeItem}
                                aria-current={pathname.startsWith(appHref) ? "page" : undefined}
                              >
                                <Box size={14} aria-hidden="true" />
                                <span className={styles.treeLabel}>{app.slug}</span>
                                <span
                                  className="dot"
                                  data-tone={applicationStatus(app.status).tone}
                                  title={applicationStatus(app.status).label}
                                />
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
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
              {(me?.email ?? "?").slice(0, 1).toUpperCase()}
            </span>
            <span className={styles.userText}>
              <span className={styles.userName}>
                Local admin <span className={styles.dev}>Dev mode</span>
              </span>
              <span className={`muted ${styles.userEmail}`}>{me?.email ?? "Not connected"}</span>
            </span>
            <ThemeToggle />
          </div>
        </div>
      </aside>
    </>
  );
}
