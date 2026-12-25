import type { Metadata } from "next";
import { LogViewer } from "@/components/logs/log-viewer";
import { getApplication } from "@/lib/api/applications";
import { orNotFound } from "@/lib/api/or-not-found";

interface Props {
  params: Promise<{ applicationId: string }>;
}

export const metadata: Metadata = { title: "Logs" };

export default async function LogsPage({ params }: Props) {
  const app = await orNotFound(getApplication((await params).applicationId));
  return <LogViewer applicationId={app.id} slug={app.slug} />;
}
