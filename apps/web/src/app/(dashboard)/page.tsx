import { CreateProjectButton } from "@/components/projects/create-project-dialog";
import { ProjectBrowser } from "@/components/projects/project-browser";
import { TopBar } from "@/components/shell/top-bar";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { listApplications } from "@/lib/api/applications";
import { getMe } from "@/lib/api/platform";
import { listProjects } from "@/lib/api/projects";
import { isAdmin } from "@/lib/format/access";
import { projectLimitReason } from "@/lib/format/limits";
import { ProjectScopeSwitch } from "@/components/projects/project-scope-switch";

interface ProjectsPageProps {
  searchParams: Promise<{ view?: string }>;
}

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const me = await getMe();
  // Admins can switch to every user's projects; developers only ever see their own.
  const all = isAdmin(me) && (await searchParams).view === "all";
  const { items } = await listProjects({ all });
  const projects = await Promise.all(
    items.map(async (project) => ({
      project,
      apps: (await listApplications(project.id)).items,
    })),
  );
  const limitReason = projectLimitReason(items, me);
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
            <div className="row">
              <h1 className="page-title">Projects</h1>
              {isAdmin(me) && <ProjectScopeSwitch all={all} />}
            </div>
            <p className="muted">Group your applications. Each project has one owner.</p>
            {limitReason && <p className="hint">{limitReason}</p>}
          </div>
          {projects.length > 0 && <CreateProjectButton disabledReason={limitReason} />}
        </div>
        <ProjectBrowser projects={projects} ownerFor={all ? me.id : undefined} />
      </main>
    </>
  );
}
