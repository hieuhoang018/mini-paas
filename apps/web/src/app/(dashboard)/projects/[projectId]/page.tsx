import { Plus, Settings, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActivityList } from "@/components/activity/activity-list";
import { AppsTable } from "@/components/projects/apps-table";
import { NotOwnerNotice } from "@/components/projects/not-owner-notice";
import { TopBar } from "@/components/shell/top-bar";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { StatusBadge } from "@/components/ui/status-badge";
import { listApplications } from "@/lib/api/applications";
import { listProjectEvents } from "@/lib/api/observability";
import { orNotFound } from "@/lib/api/or-not-found";
import { getMe } from "@/lib/api/platform";
import { appLimitReason } from "@/lib/format/limits";
import { getProject } from "@/lib/api/projects";
import { notOwnerReason } from "@/lib/format/access";
import { summarizeStatuses } from "@/lib/format/status";

interface Props {
  params: Promise<{ projectId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getProject((await params).projectId).catch(() => null);
  return { title: project?.name ?? "Project" };
}

export default async function ProjectPage({ params }: Props) {
  const { projectId } = await params;
  const project = await orNotFound(getProject(projectId));
  const [{ items: apps }, events, me] = await Promise.all([
    listApplications(projectId),
    listProjectEvents(projectId),
    getMe(),
  ]);
  const notOwner = notOwnerReason(project, me);
  const atLimit = notOwner ? undefined : appLimitReason(apps, me);
  const cannotCreate = notOwner ?? atLimit;
  const deleting = project.status === "DELETING";
  const changing =
    deleting || apps.some((a) => a.status === "DEPLOYING" || a.status === "DELETING");

  return (
    <>
      <TopBar crumbs={[{ label: "Projects", href: "/" }, { label: project.name }]} />
      <main className="content stack" style={{ gap: 32 }}>
        <AutoRefresh active={changing} />
        {deleting && (
          <p className="notice" data-tone="removing" role="status">
            <Trash2 size={16} aria-hidden="true" />
            <span>
              Project is being deleted. Namespace <code>{project.namespace}</code> is terminating.
              Actions are disabled.
            </span>
            <StatusBadge label="Deleting" tone="removing" />
          </p>
        )}
        <NotOwnerNotice project={project} me={me} />
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-title">
              {project.name} <span className="mono muted small">{project.namespace}</span>
            </h1>
            <p className="muted small">
              {apps.length === 0 ? "No applications" : summarizeStatuses(apps.map((a) => a.status))}
            </p>
            {atLimit && !deleting && <p className="hint">{atLimit}</p>}
          </div>
          {!deleting && (
            <div className="row">
              <Link href={`/projects/${project.id}/settings`} className="button">
                <Settings size={14} aria-hidden="true" />
                Project settings
              </Link>
              {cannotCreate ? (
                <button
                  type="button"
                  className="button"
                  data-variant="primary"
                  disabled
                  title={cannotCreate}
                >
                  <Plus size={16} aria-hidden="true" />
                  Create application
                </button>
              ) : (
                <Link
                  href={`/projects/${project.id}/apps/new`}
                  className="button"
                  data-variant="primary"
                >
                  <Plus size={16} aria-hidden="true" />
                  Create application
                </Link>
              )}
            </div>
          )}
        </div>

        <section className="stack" aria-labelledby="apps-heading">
          <h2 id="apps-heading" className="section-title">
            Applications ({apps.length})
          </h2>
          <AppsTable
            apps={apps}
            createHref={deleting || cannotCreate ? undefined : `/projects/${project.id}/apps/new`}
          />
        </section>

        <section className="stack" aria-labelledby="activity-heading">
          <h2 id="activity-heading" className="section-title">
            Recent project activity
          </h2>
          <ActivityList events={events.items} />
        </section>
      </main>
    </>
  );
}
