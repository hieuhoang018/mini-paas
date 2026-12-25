"use client";

import type { ApplicationDto, ProjectDto } from "@minipaas/contracts";
import { FolderOpen, LayoutGrid, List, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { applicationStatus, projectStatus, summarizeStatuses } from "@/lib/format/status";
import { EmptyState } from "../ui/empty-state";
import { RelativeTime } from "../ui/relative-time";
import { StatusBadge } from "../ui/status-badge";
import { CreateProjectButton } from "./create-project-dialog";
import styles from "./project-browser.module.css";

export interface ProjectWithApps {
  project: ProjectDto;
  apps: ApplicationDto[];
}

interface ProjectBrowserProps {
  projects: ProjectWithApps[];
  /** Admin "All" view: show each project's owner ("You" for this user id). */
  ownerFor?: string;
}

/** Grid or list of projects with a name filter. */
export function ProjectBrowser({ projects, ownerFor }: ProjectBrowserProps) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={<FolderOpen size={24} aria-hidden="true" />}
        action={<CreateProjectButton />}
      >
        No projects yet. A project groups your apps and gets its own namespace.
      </EmptyState>
    );
  }

  const q = query.trim().toLowerCase();
  const shown = projects.filter(
    ({ project }) => !q || project.name.toLowerCase().includes(q) || project.slug.includes(q),
  );

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <label className={styles.search}>
          <Search size={14} aria-hidden="true" />
          <span className="sr-only">Filter projects</span>
          <input
            type="search"
            className="input"
            placeholder="Filter projects..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className={styles.toggle} role="group" aria-label="Layout">
          <button
            type="button"
            className="button"
            data-variant="ghost"
            data-size="icon"
            aria-pressed={view === "grid"}
            aria-label="Grid"
            onClick={() => setView("grid")}
          >
            <LayoutGrid size={14} />
          </button>
          <button
            type="button"
            className="button"
            data-variant="ghost"
            data-size="icon"
            aria-pressed={view === "list"}
            aria-label="List"
            onClick={() => setView("list")}
          >
            <List size={14} />
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="muted">No projects match “{query}”.</p>
      ) : (
        <ul className={styles.list} data-view={view}>
          {shown.map(({ project, apps }) => (
            <li key={project.id}>
              <ProjectCard project={project} apps={apps} ownerFor={ownerFor} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProjectCard({ project, apps, ownerFor }: ProjectWithApps & { ownerFor?: string }) {
  const deleting = project.status === "DELETING";
  const summary = deleting
    ? "Removing namespace"
    : apps.length === 0
      ? "No applications"
      : summarizeStatuses(apps.map((a) => a.status));
  const updated = [project.updatedAt, ...apps.map((a) => a.updatedAt)].sort().at(-1)!;

  return (
    <article className={styles.card} data-deleting={deleting || undefined}>
      <div className={styles.cardHead}>
        <h2 className="section-title">
          <Link href={`/projects/${project.id}`} className={styles.cardLink}>
            {project.name}
          </Link>{" "}
          <span className="mono muted">{project.slug}</span>
        </h2>
        {deleting && <StatusBadge {...projectStatus(project.status)} />}
      </div>
      {ownerFor && (
        <p className={`muted ${styles.meta}`}>
          Owner: {project.ownerId === ownerFor ? "You" : project.owner.name}
        </p>
      )}
      <p className={`mono muted ${styles.meta}`}>{project.namespace}</p>
      <p className={`mono muted ${styles.meta}`}>
        {apps.length} {apps.length === 1 ? "application" : "applications"} · {summary}
      </p>
      {apps.length > 0 && (
        <ul className={styles.apps}>
          {apps.map((app) => (
            <li key={app.id}>
              <Link
                href={`/apps/${app.id}`}
                className="chip"
                data-tone={applicationStatus(app.status).tone}
              >
                <span className="dot" data-tone={applicationStatus(app.status).tone} />
                {app.slug}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className={`mono muted ${styles.foot}`}>
        {deleting ? (
          "Deleting now"
        ) : (
          <>
            Updated <RelativeTime iso={updated} />
          </>
        )}
      </p>
    </article>
  );
}
