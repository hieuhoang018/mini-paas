import type { Metadata } from "next";
import { DeployTable } from "@/components/deployments/deploy-table";
import { getApplication } from "@/lib/api/applications";
import { listDeployments } from "@/lib/api/deployments";
import { orNotFound } from "@/lib/api/or-not-found";
import { isActiveDeployment } from "@/lib/format/status";

interface Props {
  params: Promise<{ applicationId: string }>;
}

export const metadata: Metadata = { title: "Deploys" };

export default async function DeploysPage({ params }: Props) {
  const { applicationId } = await params;
  const app = await orNotFound(getApplication(applicationId));
  const firstPage = await listDeployments(app.id);
  const locked =
    app.status === "DELETING" ||
    (app.latestDeployment ? isActiveDeployment(app.latestDeployment.status) : false);
  return <DeployTable applicationId={app.id} firstPage={firstPage} locked={locked} />;
}
