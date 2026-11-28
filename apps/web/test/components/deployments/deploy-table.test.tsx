import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { APP_ID, makeDeployment } from "../../helpers/fixtures";
import { navigationMock, router } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
vi.mock("../../../src/lib/api/deployments", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  deploy: vi.fn(),
  listDeployments: vi.fn(),
}));

const { deploy, listDeployments } = await import("../../../src/lib/api/deployments");
const { DeployTable, filterDeployments } =
  await import("../../../src/components/deployments/deploy-table");

const ready = makeDeployment({ id: "00000000-0000-7000-8000-000000aaaaaa" });
const failed = makeDeployment({
  id: "00000000-0000-7000-8000-000000bbbbbb",
  status: "FAILED",
  image: "ghcr.io/x/missing:1",
  error: { code: "IMAGE_PULL_FAILED", message: "Not found" },
});
const older = makeDeployment({
  id: "00000000-0000-7000-8000-000000cccccc",
  image: "nginx:1.28-alpine",
});

describe("filterDeployments", () => {
  it("filters by status and searches ids and images", () => {
    const rows = [failed, ready, older];
    expect(filterDeployments(rows, "failed", "")).toEqual([failed]);
    expect(filterDeployments(rows, "all", "dep_cccccc")).toEqual([older]);
    expect(filterDeployments(rows, "all", "1.28")).toEqual([older]);
    expect(filterDeployments(rows, "progress", "")).toEqual([]);
  });
});

describe("DeployTable", () => {
  const page = { items: [failed, ready, older], nextCursor: "c2" };

  it("marks the newest ready deployment as current and offers rollback on older ones", () => {
    renderWithShell(<DeployTable applicationId={APP_ID} firstPage={page} locked={false} />);
    expect(screen.getByText("dep_aaaaaa").parentElement).toHaveTextContent("Current");
    expect(screen.getAllByRole("button", { name: "Roll back to this" })).toHaveLength(1);
    expect(screen.getByText("IMAGE_PULL_FAILED")).toBeInTheDocument();
  });

  it("rolls back by deploying that deployment's settings", async () => {
    vi.mocked(deploy).mockResolvedValue({ deploymentId: "new", status: "QUEUED" });
    renderWithShell(<DeployTable applicationId={APP_ID} firstPage={page} locked={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Roll back to this" }));
    await userEvent.click(screen.getByRole("button", { name: "Deploy" }));
    expect(deploy).toHaveBeenCalledWith(APP_ID, {
      image: "nginx:1.28-alpine",
      containerPort: 80,
      resources: { cpuMillicores: 100, memoryMiB: 128 },
      healthCheckPath: null,
    });
    expect(router.push).toHaveBeenCalledWith(`/apps/${APP_ID}/deploys/new`);
  });

  it("loads older pages", async () => {
    vi.mocked(listDeployments).mockResolvedValue({
      items: [makeDeployment({ id: "00000000-0000-7000-8000-000000dddddd" })],
      nextCursor: null,
    });
    renderWithShell(<DeployTable applicationId={APP_ID} firstPage={page} locked={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Show older deployments" }));
    expect(await screen.findByText("dep_dddddd")).toBeInTheDocument();
    expect(listDeployments).toHaveBeenCalledWith(APP_ID, "c2");
    expect(
      screen.queryByRole("button", { name: "Show older deployments" }),
    ).not.toBeInTheDocument();
  });

  it("disables rollback while the app is busy", () => {
    renderWithShell(<DeployTable applicationId={APP_ID} firstPage={page} locked />);
    expect(screen.getByRole("button", { name: "Roll back to this" })).toBeDisabled();
  });
});
