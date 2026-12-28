import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeploymentChart } from "@/components/admin/deployment-chart";
import { RecentFailures } from "@/components/admin/recent-failures";
import { RecentJobs } from "@/components/admin/recent-jobs";
import { StatTiles } from "@/components/admin/stat-tiles";
import { WorkersCard } from "@/components/admin/workers-card";
import styles from "@/components/admin/overview.module.css";
import { TopBar } from "@/components/shell/top-bar";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { getAdminOverview } from "@/lib/api/admin";
import { getClusterStatus, getMe } from "@/lib/api/platform";

export const metadata: Metadata = { title: "Overview" };

/** Refresh while open: the numbers change with every deploy. */
const REFRESH_MS = 10_000;

export default async function AdminOverviewPage() {
  const me = await getMe();
  // Developers don't see this page at all (the API would answer 403 ADMIN_ONLY).
  if (me.role !== "ADMIN") notFound();
  const [overview, cluster] = await Promise.all([
    getAdminOverview(),
    getClusterStatus().catch(() => null),
  ]);

  return (
    <>
      <TopBar crumbs={[{ label: "Overview" }]} />
      <main className="content stack" style={{ gap: 24 }}>
        <AutoRefresh active intervalMs={REFRESH_MS} />
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="muted">
            Every project on this platform. Deploy counts cover the last {overview.deployments.days}{" "}
            days.
          </p>
        </div>

        <StatTiles overview={overview} />

        <div className={styles.grid}>
          <section className="card" aria-labelledby="chart-heading">
            <h2 id="chart-heading" className="section-title" style={{ marginBottom: 16 }}>
              Finished deployments per day
            </h2>
            <DeploymentChart days={overview.deployments.daily} />
          </section>
          <WorkersCard cluster={cluster} workers={overview.workers} />
        </div>

        <div className={styles.grid}>
          <section className="stack" aria-labelledby="jobs-heading">
            <h2 id="jobs-heading" className="section-title">
              Recent jobs
            </h2>
            <RecentJobs jobs={overview.recentJobs} />
          </section>
          <RecentFailures failures={overview.recentFailures} />
        </div>
      </main>
    </>
  );
}
