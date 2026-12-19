import type { ReactNode } from "react";
import { AppHeader } from "@/components/applications/app-header";
import { AppTabs } from "@/components/applications/app-tabs";
import { ActiveProject } from "@/components/shell/active-project";
import { TopBar } from "@/components/shell/top-bar";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { getApplication } from "@/lib/api/applications";
import { orNotFound } from "@/lib/api/or-not-found";
import { getProject } from "@/lib/api/projects";
import { isActiveDeployment } from "@/lib/format/status";

interface Props {
  children: ReactNode;
  params: Promise<{ applicationId: string }>;
}

/** Shared by every app tab: breadcrumb, header, tabs, and refresh while things change. */
export default async function AppLayout({ children, params }: Props) {
  const { applicationId } = await params;
  const app = await orNotFound(getApplication(applicationId));
  const project = await getProject(app.projectId);
  const changing =
    app.status === "DELETING" ||
    (app.latestDeployment ? isActiveDeployment(app.latestDeployment.status) : false);

  return (
    <>
      <ActiveProject projectId={project.id} />
      <TopBar
        crumbs={[
          { label: "Projects", href: "/" },
          { label: project.name, href: `/projects/${project.id}` },
          { label: app.slug },
        ]}
      />
      <main className="content">
        <AutoRefresh active={changing} />
        <AppHeader app={app} />
        <AppTabs applicationId={app.id} builds={app.source.type === "GITHUB"} />
        {children}
      </main>
    </>
  );
}
