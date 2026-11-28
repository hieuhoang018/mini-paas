import { CreateProjectButton } from "@/components/projects/create-project-dialog";
import { ProjectBrowser } from "@/components/projects/project-browser";
import { TopBar } from "@/components/shell/top-bar";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { listApplications } from "@/lib/api/applications";
import { listProjects } from "@/lib/api/projects";

export default async function ProjectsPage() {
  const { items } = await listProjects();
  const projects = await Promise.all(
    items.map(async (project) => ({
      project,
      apps: (await listApplications(project.id)).items,
    })),
  );
  const changing = projects.some(
    ({ project, apps }) =>
      project.status === "DELETING" ||
      apps.some((a) => a.status === "DEPLOYING" || a.status === "DELETING"),
  );

  return (
    <>
      <TopBar crumbs={[{ label: "Projects" }]} />
      <main className="content">
        <AutoRefresh active={changing} />
        <div className="page-head">
          <div>
            <h1 className="page-title">Projects</h1>
            <p className="muted">Single-owner namespaces for grouping your applications.</p>
          </div>
          {projects.length > 0 && <CreateProjectButton />}
        </div>
        <ProjectBrowser projects={projects} />
      </main>
    </>
  );
}
