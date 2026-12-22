import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { navigationMock } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
vi.mock("../../../src/lib/api/github", () => ({
  linkInstallation: vi.fn(),
  listInstallations: vi.fn(),
}));

const { linkInstallation, listInstallations } = await import("../../../src/lib/api/github");
const { GithubSetup } = await import("../../../src/components/github/github-setup");
const { ApiError } = await import("../../../src/lib/api/api-error");

const installation = (githubInstallationId: string) => ({
  id: "i1",
  githubInstallationId,
  accountLogin: "octo",
  accountType: "User",
  suspended: false,
  createdAt: "2026-12-01T10:00:00.000Z",
});

describe("GithubSetup", () => {
  it("links the installation once and confirms it", async () => {
    vi.mocked(linkInstallation).mockResolvedValue({
      id: "i1",
      githubInstallationId: "77",
      accountLogin: "octo",
      accountType: "User",
      suspended: false,
      createdAt: "2026-12-01T10:00:00.000Z",
    });
    renderWithShell(<GithubSetup installationId="77" state="signed-state" />);
    expect(screen.getByText("Connecting GitHub…")).toBeInTheDocument();
    expect(await screen.findByText("GitHub connected")).toBeInTheDocument();
    expect(screen.getByText("octo")).toBeInTheDocument();
    expect(linkInstallation).toHaveBeenCalledTimes(1);
    expect(linkInstallation).toHaveBeenCalledWith("77", "signed-state");
  });

  it("explains an expired install link", async () => {
    vi.mocked(linkInstallation).mockRejectedValue(
      new ApiError(400, "INVALID_INSTALL_STATE", "Invalid state"),
    );
    vi.mocked(listInstallations).mockResolvedValue({ items: [installation("99")] });
    renderWithShell(<GithubSetup installationId="77" state="old" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/expired/);
    expect(screen.getByRole("link", { name: "Back to GitHub" })).toHaveAttribute("href", "/github");
  });

  it("shows a reloaded setup page as connected when the installation is already linked", async () => {
    vi.mocked(linkInstallation).mockRejectedValue(
      new ApiError(400, "INVALID_INSTALL_STATE", "Invalid state"),
    );
    vi.mocked(listInstallations).mockResolvedValue({ items: [installation("77")] });
    renderWithShell(<GithubSetup installationId="77" state="used" />);
    expect(await screen.findByText("GitHub connected")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("doesn't look up installations for other link errors", async () => {
    vi.mocked(linkInstallation).mockRejectedValue(
      new ApiError(409, "INSTALLATION_LINKED_ELSEWHERE", "Linked elsewhere"),
    );
    renderWithShell(<GithubSetup installationId="77" state="s" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/another user/);
    expect(listInstallations).not.toHaveBeenCalled();
  });

  it("fails without calling the API when GitHub sent no installation", () => {
    vi.mocked(linkInstallation).mockClear();
    renderWithShell(<GithubSetup installationId={null} state="s" />);
    expect(screen.getByRole("alert")).toHaveTextContent(/didn't send an installation/);
    expect(linkInstallation).not.toHaveBeenCalled();
  });
});
