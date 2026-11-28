import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { APP_ID } from "../../helpers/fixtures";
import { renderWithShell } from "../../helpers/render";

vi.mock("../../../src/lib/api/observability", () => ({ getLogs: vi.fn() }));

const { getLogs } = await import("../../../src/lib/api/observability");
const { LogViewer } = await import("../../../src/components/logs/log-viewer");

const pod = {
  pod: "app-1",
  deploymentId: "d1",
  phase: "Running",
  ready: true,
  restartCount: 0,
  truncated: false,
  lines: ["GET / 200", "GET /missing 404", "GET / 200"],
};

describe("LogViewer", () => {
  it("filters lines by search and clears the view", async () => {
    vi.mocked(getLogs).mockResolvedValue({
      applicationId: APP_ID,
      tail: 200,
      previous: false,
      pods: [pod],
    });
    renderWithShell(<LogViewer applicationId={APP_ID} slug="hello" />);
    expect(await screen.findByText("GET /missing 404")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Search logs"), "404");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);

    await userEvent.clear(screen.getByLabelText("Search logs"));
    await userEvent.click(screen.getByRole("button", { name: /Clear/ }));
    expect(screen.getByText("No output yet.")).toBeInTheDocument();
  });

  it("reloads right away with new options", async () => {
    vi.mocked(getLogs).mockResolvedValue({
      applicationId: APP_ID,
      tail: 200,
      previous: false,
      pods: [],
    });
    renderWithShell(<LogViewer applicationId={APP_ID} slug="hello" />);
    expect(await screen.findByText(/No pods are running/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Previous container"));
    expect(getLogs).toHaveBeenLastCalledWith(
      APP_ID,
      { tail: 200, previous: true },
      expect.anything(),
    );
  });
});
