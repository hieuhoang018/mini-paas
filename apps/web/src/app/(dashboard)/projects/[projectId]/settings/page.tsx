import type { Metadata } from "next";
import { DeleteProject } from "@/components/projects/delete-project";
import { QuotaCard } from "@/components/projects/quota-card";
import { TopBar } from "@/components/shell/top-bar";
import { listApplications } from "@/lib/api/applications";
import { orNotFound } from "@/lib/api/or-not-found";
import { getProject, getProjectQuota } from "@/lib/api/projects";

interface Props {
  params: Promise<{ projectId: string }>;
}

export const metadata: Metadata = { title: "Project settings" };

export default async function ProjectSettingsPage({ params }: Props) {
  const { projectId } = await params;
  const project = await orNotFound(getProject(projectId));
  const [{ items: apps }, quota] = await Promise.all([
    listApplications(projectId),
    getProjectQuota(projectId),
  ]);

  return (
    <>
      <TopBar
        crumbs={[
          { label: "Projects", href: "/" },
          { label: project.name, href: `/projects/${project.id}` },
          { label: "Settings" },
        ]}
      />
      <main className="content stack" style={{ gap: 24 }}>
        <h1 className="page-title">Project settings</h1>

        <section className="card" aria-labelledby="general-heading">
          <h2 id="general-heading" className="section-title" style={{ marginBottom: 16 }}>
            General & Kubernetes namespace
          </h2>
          <dl className="facts">
            <div>
              <dt>Project name</dt>
              <dd>{project.name}</dd>
            </div>
            <div>
              <dt>Slug</dt>
              <dd className="mono">{project.slug}</dd>
            </div>
            <div>
              <dt>Kubernetes namespace</dt>
              <dd className="mono">{project.namespace}</dd>
            </div>
          </dl>
        </section>

        <QuotaCard quota={quota} />

        {project.status !== "DELETING" && (
          <section className="card" aria-labelledby="delete-heading" data-danger>
            <h2
              id="delete-heading"
              className="section-title"
              style={{ marginBottom: 12, color: "var(--failed)" }}
            >
              Delete project
            </h2>
            <DeleteProject
              projectId={project.id}
              slug={project.slug}
              namespace={project.namespace}
              appCount={apps.length}
            />
          </section>
        )}
      </main>
    </>
  );
}
