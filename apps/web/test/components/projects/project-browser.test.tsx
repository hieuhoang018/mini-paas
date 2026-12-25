import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ProjectDto } from "@minipaas/contracts";
import { describe, expect, it, vi } from "vitest";
import { makeApp } from "../../helpers/fixtures";
import { navigationMock } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
const { ProjectBrowser } = await import("../../../src/components/projects/project-browser");

const project = (over: Partial<ProjectDto>): ProjectDto => ({
  id: "p1",
  name: "Demo Shop",
  slug: "demo-shop",
  ownerId: "u1",
  namespace: "mp-01a21d882f0b",
  status: "ACTIVE",
  createdAt: "2026-11-28T09:00:00.000Z",
  updatedAt: "2026-11-28T09:00:00.000Z",
  ...over,
});

describe("ProjectBrowser", () => {
  it("invites creating the first project", () => {
    renderWithShell(<ProjectBrowser projects={[]} />);
    expect(screen.getByRole("button", { name: "Create project" })).toBeInTheDocument();
  });

  it("summarizes apps and filters by name", async () => {
    renderWithShell(
      <ProjectBrowser
        projects={[
          {
            project: project({}),
            apps: [makeApp(), makeApp({ id: "a2", slug: "api", status: "FAILED" })],
          },
          {
            project: project({ id: "p2", name: "Billing", slug: "billing", status: "DELETING" }),
            apps: [],
          },
        ]}
      />,
    );
    expect(screen.getByText(/2 applications · 1 Running, 1 Failed/)).toBeInTheDocument();
    expect(screen.getByText("Deleting")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Filter projects"), "bill");
    expect(screen.queryByText("Demo Shop")).not.toBeInTheDocument();
    expect(screen.getByText("Billing")).toBeInTheDocument();
  });
});
