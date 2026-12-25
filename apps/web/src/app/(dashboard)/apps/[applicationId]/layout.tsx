import type { ReactNode } from "react";
import { AppHeader } from "@/components/applications/app-header";
import { AppTabs } from "@/components/applications/app-tabs";
import { NotOwnerNotice } from "@/components/projects/not-owner-notice";
import { TopBar } from "@/components/shell/top-bar";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { getApplication } from "@/lib/api/applications";
import { orNotFound } from "@/lib/api/or-not-found";
import { getMe } from "@/lib/api/platform";
import { getProject } from "@/lib/api/projects";
import { notOwnerReason } from "@/lib/format/access";
import { isActiveDeployment } from "@/lib/format/status";

interface Props {
  children: ReactNode;
  params: Promise<{ applicationId: string }>;
}

/** Shared by every app tab: breadcrumb, header, tabs, and refresh while things change. */
export default async function AppLayout({ children, params }: Props) {
  const { applicationId } = await params;
  const app = await orNotFound(getApplication(applicationId));
  const [project, me] = await Promise.all([getProject(app.projectId), getMe()]);
  const changing =
    app.status === "DELETING" ||
    (app.latestDeployment ? isActiveDeployment(app.latestDeployment.status) : false);

  return (
    <>
      <TopBar
        crumbs={[
          { label: "Projects", href: "/" },
          { label: project.name, href: `/projects/${project.id}` },
          { label: app.slug },
        ]}
      />
      <main className="content">
        <AutoRefresh active={changing} />
        <div style={{ marginBottom: 20 }}>
          <NotOwnerNotice project={project} me={me} />
        </div>
        <AppHeader app={app} notOwnerReason={notOwnerReason(project, me)} />
        <AppTabs applicationId={app.id} builds={app.source.type === "GITHUB"} />
        {children}
      </main>
    </>
  );
}
