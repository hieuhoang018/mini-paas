import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { APP_ID, makeBuild } from "../../helpers/fixtures";
import { navigationMock } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
vi.mock("../../../src/lib/api/builds", () => ({ listBuilds: vi.fn() }));

const { listBuilds } = await import("../../../src/lib/api/builds");
const { BuildTable } = await import("../../../src/components/builds/build-table");

const page = (items = [makeBuild()], nextCursor: string | null = null) => ({ items, nextCursor });

describe("BuildTable", () => {
  it("invites a push when there are no builds", () => {
    renderWithShell(<BuildTable applicationId={APP_ID} branch="main" firstPage={page([])} />);
    expect(screen.getByText("No builds yet")).toBeInTheDocument();
    expect(screen.getByText("main")).toBeInTheDocument();
  });

  it("shows status, commit, the deployment link, and the run link", () => {
    renderWithShell(<BuildTable applicationId={APP_ID} branch="main" firstPage={page()} />);
    expect(screen.getByText("Succeeded")).toBeInTheDocument();
    expect(screen.getByText("1a2b3c4")).toBeInTheDocument();
    expect(screen.getByText("Add health endpoint")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "dep_0000d1" })).toHaveAttribute(
      "href",
      `/apps/${APP_ID}/deploys/${makeBuild().deploymentId}`,
    );
    expect(screen.getByRole("link", { name: /View run/ })).toHaveAttribute(
      "href",
      makeBuild().runUrl,
    );
  });

  it("explains builds that weren't deployed, and marks re-runs", () => {
    const rows = [
      makeBuild({ id: "b1", deploymentId: null, deployErrorCode: "IMAGE_NOT_PUBLIC" }),
      makeBuild({ id: "b2", deploymentId: null, status: "FAILED", runAttempt: 2 }),
      makeBuild({ id: "b3", deploymentId: null, status: "IN_PROGRESS", finishedAt: null }),
      makeBuild({ id: "b4", deploymentId: null }),
    ];
    renderWithShell(<BuildTable applicationId={APP_ID} branch="main" firstPage={page(rows)} />);
    expect(screen.getByText("Image not public")).toHaveAttribute(
      "title",
      expect.stringMatching(/Make the GHCR package public/),
    );
    expect(screen.getByText("Not deployed")).toBeInTheDocument();
    expect(screen.getByText(/attempt 2/)).toBeInTheDocument();
    expect(screen.getByText("Building")).toBeInTheDocument();
    expect(screen.getByText("Deploying…")).toBeInTheDocument();
  });

  it("loads more builds", async () => {
    vi.mocked(listBuilds).mockResolvedValue(
      page([makeBuild({ id: "old", commitMessage: "Older commit", deploymentId: null })]),
    );
    renderWithShell(
      <BuildTable applicationId={APP_ID} branch="main" firstPage={page([makeBuild()], "c1")} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(listBuilds).toHaveBeenCalledWith(APP_ID, "c1");
    expect(await screen.findByText("Older commit")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });
});
