import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { navigationMock } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
const { CreateProjectButton } =
  await import("../../../src/components/projects/create-project-dialog");

describe("CreateProjectButton", () => {
  it("is disabled with the reason at the projects limit", () => {
    renderWithShell(<CreateProjectButton disabledReason="You have 5 of 5 projects." />);
    const button = screen.getByRole("button", { name: "Create project" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", "You have 5 of 5 projects.");
  });

  it("is enabled otherwise", () => {
    renderWithShell(<CreateProjectButton />);
    expect(screen.getByRole("button", { name: "Create project" })).toBeEnabled();
  });
});
