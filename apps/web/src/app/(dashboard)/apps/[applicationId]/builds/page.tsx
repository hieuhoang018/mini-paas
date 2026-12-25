import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BuildTable } from "@/components/builds/build-table";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { getApplication } from "@/lib/api/applications";
import { listBuilds } from "@/lib/api/builds";
import { orNotFound } from "@/lib/api/or-not-found";
import { isActiveBuild } from "@/lib/format/builds";

interface Props {
  params: Promise<{ applicationId: string }>;
}

export const metadata: Metadata = { title: "Builds" };

export default async function BuildsPage({ params }: Props) {
  const app = await orNotFound(getApplication((await params).applicationId));
  if (app.source.type !== "GITHUB") notFound();
  const firstPage = await listBuilds(app.id);
  // Refresh while GitHub is still running a build, or a passed build waits for its deploy.
  const changing = firstPage.items.some(
    (b) =>
      isActiveBuild(b.status) ||
      (b.status === "SUCCEEDED" && !b.deploymentId && !b.deployErrorCode),
  );
  return (
    <div className="stack">
      <AutoRefresh active={changing} intervalMs={5000} />
      <p className="muted small" style={{ margin: 0 }}>
        Runs of <code>{app.source.workflowPath}</code> on <code>{app.source.branch}</code>. Every
        successful build deploys; a failed one never changes the running version.
      </p>
      <BuildTable applicationId={app.id} branch={app.source.branch} firstPage={firstPage} />
    </div>
  );
}
