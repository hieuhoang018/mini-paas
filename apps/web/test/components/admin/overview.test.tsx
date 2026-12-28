import type { AdminOverviewDto } from "@minipaas/contracts";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DeploymentChart } from "../../../src/components/admin/deployment-chart";
import { RecentJobs } from "../../../src/components/admin/recent-jobs";
import { StatTiles } from "../../../src/components/admin/stat-tiles";
import { WorkersCard } from "../../../src/components/admin/workers-card";

const overview: AdminOverviewDto = {
  generatedAt: "2026-12-28T12:00:00.000Z",
  projects: 3,
  apps: { total: 5, running: 4, failed: 1, deploying: 0 },
  deployments: {
    days: 14,
    ready: 27,
    failed: 1,
    successRate: 27 / 28,
    medianDurationMs: 34_000,
    daily: [
      { date: "2026-12-27", ready: 2, failed: 1 },
      { date: "2026-12-28", ready: 0, failed: 0 },
    ],
  },
  jobs: { pending: 2, running: 1, oldestPendingAt: null },
  workers: [],
  recentJobs: [],
  recentFailures: [],
};

describe("admin overview", () => {
  it("shows the headline numbers", () => {
    render(<StatTiles overview={overview} />);
    const tile = (label: string) => screen.getByText(label).closest("div")!;
    expect(within(tile("Apps")).getByText("5")).toBeInTheDocument();
    expect(within(tile("Success rate")).getByText("96.4%")).toBeInTheDocument();
    expect(within(tile("Success rate")).getByText("28 deploys, 14 days")).toBeInTheDocument();
    expect(within(tile("Median deploy")).getByText("34s")).toBeInTheDocument();
    expect(within(tile("Pending jobs")).getByText("1 running")).toBeInTheDocument();
  });

  it("draws the chart with a table of the same numbers", () => {
    render(<DeploymentChart days={overview.deployments.daily} />);
    const table = screen.getByRole("table", { name: "Finished deployments per day" });
    const rows = within(table).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("Dec 27" + "2" + "1");
    expect(screen.getAllByRole("tooltip", { hidden: true })[0]).toHaveTextContent(
      "Dec 272 ready, 1 failed",
    );
  });

  it("warns when no worker is online", () => {
    render(
      <WorkersCard
        cluster={{ status: "reachable", checkedAt: overview.generatedAt }}
        workers={[
          {
            id: "host-1-abc",
            startedAt: "2026-12-28T09:00:00.000Z",
            lastSeenAt: "2026-12-28T10:00:00.000Z",
            online: false,
            clusterOk: true,
          },
        ]}
      />,
    );
    expect(screen.getByText("Reachable")).toBeInTheDocument();
    expect(screen.getByText("Offline")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("No worker is running");
  });

  it("lists recent jobs, linking to apps that still exist", () => {
    render(
      <RecentJobs
        jobs={[
          {
            id: "j1",
            kind: "DEPLOY",
            status: "PENDING",
            projectName: "Shop",
            applicationName: "Web",
            applicationId: "a1",
            lastErrorCode: "K8S_UNAVAILABLE",
            updatedAt: "2026-12-28T11:59:00.000Z",
          },
          {
            id: "j2",
            kind: "DELETE_APPLICATION",
            status: "DONE",
            projectName: "Shop",
            applicationName: null,
            applicationId: null,
            lastErrorCode: null,
            updatedAt: "2026-12-28T11:00:00.000Z",
          },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Shop / Web" })).toHaveAttribute("href", "/apps/a1");
    expect(screen.getByText("Retrying")).toBeInTheDocument();
    expect(screen.getByText("Shop / deleted app")).toBeInTheDocument();
  });
});
