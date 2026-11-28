import type { Metadata } from "next";
import Link from "next/link";
import { CreateAppWizard } from "@/components/applications/create-app-wizard";
import { ActiveProject } from "@/components/shell/active-project";
import { TopBar } from "@/components/shell/top-bar";
import { orNotFound } from "@/lib/api/or-not-found";
import { getProject } from "@/lib/api/projects";

interface Props {
  params: Promise<{ projectId: string }>;
}

export const metadata: Metadata = { title: "Create application" };

export default async function NewAppPage({ params }: Props) {
  const { projectId } = await params;
  const project = await orNotFound(getProject(projectId));
  return (
    <>
      <ActiveProject projectId={project.id} />
      <TopBar
        crumbs={[
          { label: "Projects", href: "/" },
          { label: project.name, href: `/projects/${project.id}` },
          { label: "Create application" },
        ]}
        actions={
          <Link href={`/projects/${project.id}`} className="button" data-variant="ghost">
            Cancel
          </Link>
        }
      />
      <main className="content" style={{ maxWidth: 760 }}>
        {project.status === "DELETING" ? (
          <p className="notice" data-tone="removing">
            This project is being deleted, so no new applications can be added.
          </p>
        ) : (
          <CreateAppWizard projectId={project.id} projectName={project.name} />
        )}
      </main>
    </>
  );
}
