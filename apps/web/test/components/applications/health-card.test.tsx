import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeApp, makePod, makeRuntime } from "../../helpers/fixtures";
import { renderWithShell } from "../../helpers/render";

vi.mock("../../../src/lib/api/observability", () => ({ getRuntime: vi.fn() }));

const { getRuntime } = await import("../../../src/lib/api/observability");
const { HealthCard, podState } = await import("../../../src/components/applications/health-card");
const { ApiError } = await import("../../../src/lib/api/api-error");

describe("podState", () => {
  it("names the pod's condition", () => {
    expect(podState(makePod())).toEqual({ label: "Ready", tone: "ok" });
    expect(podState(makePod({ ready: false, reason: "CrashLoopBackOff" }))).toEqual({
      label: "CrashLoopBackOff",
      tone: "failed",
    });
    expect(podState(makePod({ ready: false }))).toEqual({ label: "Starting", tone: "progress" });
  });
});

describe("HealthCard", () => {
  it("shows ready replicas and each pod", async () => {
    vi.mocked(getRuntime).mockResolvedValue(makeRuntime({ pods: [makePod({ restartCount: 2 })] }));
    renderWithShell(<HealthCard app={makeApp()} />);
    expect(await screen.findByText("1/1 replica ready")).toBeInTheDocument();
    expect(screen.getByText(/Ready · 2 restarts/)).toBeInTheDocument();
  });

  it("says when the cluster can't be reached", async () => {
    vi.mocked(getRuntime).mockImplementation(async () => {
      throw new ApiError(503, "CLUSTER_UNAVAILABLE", "The cluster is unreachable.");
    });
    renderWithShell(<HealthCard app={makeApp()} />);
    expect(await screen.findByText(/The cluster is unreachable./)).toBeInTheDocument();
  });
});
