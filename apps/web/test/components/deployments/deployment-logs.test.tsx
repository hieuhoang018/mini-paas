import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { APP_ID } from "../../helpers/fixtures";
import { renderWithShell } from "../../helpers/render";

vi.mock("../../../src/lib/api/observability", () => ({ getLogs: vi.fn() }));

const { getLogs } = await import("../../../src/lib/api/observability");
const { DeploymentLogs } = await import("../../../src/components/deployments/deployment-logs");

const pod = (deploymentId: string, line: string) => ({
  pod: `app-${deploymentId}`,
  deploymentId,
  phase: "Running",
  ready: true,
  restartCount: 0,
  truncated: false,
  lines: [line],
});

describe("DeploymentLogs", () => {
  it("shows only this deployment's pods, even once it has finished", async () => {
    vi.mocked(getLogs).mockResolvedValue({
      applicationId: APP_ID,
      tail: 200,
      previous: false,
      pods: [pod("d2", "from the newer deployment"), pod("d1", "from this deployment")],
    });
    renderWithShell(<DeploymentLogs applicationId={APP_ID} deploymentId="d1" live={false} />);
    expect(await screen.findByText("from this deployment")).toBeInTheDocument();
    expect(screen.queryByText("from the newer deployment")).not.toBeInTheDocument();
  });
});
