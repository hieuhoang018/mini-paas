import type { Metadata } from "next";
import { ActivityList } from "@/components/activity/activity-list";
import { HealthCard } from "@/components/applications/health-card";
import {
  LatestDeploymentCard,
  NotDeployedCard,
  ResourceUsageCard,
  SourceCard,
} from "@/components/applications/overview-cards";
import { getApplication } from "@/lib/api/applications";
import { listApplicationEvents } from "@/lib/api/observability";
import { orNotFound } from "@/lib/api/or-not-found";
import { getMe } from "@/lib/api/platform";
import styles from "./overview.module.css";

interface Props {
  params: Promise<{ applicationId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const app = await getApplication((await params).applicationId).catch(() => null);
  return { title: app?.slug ?? "Application" };
}

export default async function AppOverviewPage({ params }: Props) {
  const { applicationId } = await params;
  const app = await orNotFound(getApplication(applicationId));
  const [events, me] = await Promise.all([
    listApplicationEvents(app.id),
    getMe().catch(() => null),
  ]);

  return (
    <div className="stack" style={{ gap: 24 }}>
      {!app.latestDeployment && app.status !== "DELETING" && <NotDeployedCard app={app} />}
      <div className={styles.grid}>
        <HealthCard app={app} />
        <ResourceUsageCard app={app} />
        {app.latestDeployment && (
          <LatestDeploymentCard app={app} deployment={app.latestDeployment} me={me} />
        )}
        <SourceCard app={app} />
      </div>
      <section className="stack" aria-labelledby="activity-heading">
        <h2 id="activity-heading" className="section-title">
          Recent activity
        </h2>
        <ActivityList events={events.items.slice(0, 10)} />
      </section>
    </div>
  );
}
