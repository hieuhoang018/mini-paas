import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeApp } from "../../helpers/fixtures";
import { navigationMock, router } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
vi.mock("../../../src/lib/api/applications", () => ({ createApplication: vi.fn() }));
vi.mock("../../../src/lib/api/deployments", () => ({ deploy: vi.fn() }));
vi.mock("../../../src/lib/api/github", () => ({
  getGithubStatus: vi.fn(),
  listInstallations: vi.fn(),
  listRepositories: vi.fn(),
  getInstallUrl: vi.fn(),
}));

const { createApplication } = await import("../../../src/lib/api/applications");
const { deploy } = await import("../../../src/lib/api/deployments");
const github = await import("../../../src/lib/api/github");
const { CreateAppWizard, validateStep } =
  await import("../../../src/components/applications/create-app-wizard");
const { ApiError } = await import("../../../src/lib/api/api-error");

const valid = {
  source: "IMAGE" as const,
  github: { installationId: "", repositoryId: "", repository: "", branch: "" },
  image: "nginx:1.29-alpine",
  name: "hello",
  containerPort: "80",
  cpuMillicores: "100",
  memoryMiB: "128",
  healthCheckPath: "",
};

describe("validateStep", () => {
  it("accepts valid values", () => {
    expect(validateStep(1, valid)).toEqual({});
    expect(validateStep(2, valid)).toEqual({});
  });

  it("requires a repository and a branch for a GitHub source", () => {
    const gh = { ...valid, source: "GITHUB" as const };
    expect(validateStep(1, gh)).toEqual({ repositoryId: "Choose a repository." });
    const picked = {
      installationId: "i1",
      repositoryId: "42",
      repository: "octo/hello",
      branch: " ",
    };
    expect(validateStep(1, { ...gh, github: picked })).toEqual({ branch: "Enter a branch name." });
    expect(validateStep(1, { ...gh, github: { ...picked, branch: "main" } })).toEqual({});
  });

  it("flags each invalid field with a fix", () => {
    expect(validateStep(1, { ...valid, image: "nginx latest" }).image).toBeDefined();
    const errors = validateStep(2, {
      ...valid,
      name: "Hello_World",
      containerPort: "70000",
      cpuMillicores: "5",
      memoryMiB: "8192",
      healthCheckPath: "healthz",
    });
    expect(Object.keys(errors).sort()).toEqual(
      ["containerPort", "cpuMillicores", "healthCheckPath", "memoryMiB", "name"].sort(),
    );
  });
});

async function walkToReview() {
  renderWithShell(<CreateAppWizard projectId="p1" projectName="Demo Shop" />);
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.type(screen.getByLabelText("Image reference"), "nginx:1.29-alpine");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.type(screen.getByLabelText("Application name"), "hello");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
}

describe("CreateAppWizard", () => {
  it("starts with the image source selected and offers GitHub", () => {
    renderWithShell(<CreateAppWizard projectId="p1" projectName="Demo Shop" />);
    expect(screen.getByRole("button", { name: /Public container image/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /GitHub repository/ })).toBeEnabled();
  });

  it("blocks the next step until the image is valid", async () => {
    renderWithShell(<CreateAppWizard projectId="p1" projectName="Demo Shop" />);
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("This isn't a valid image reference.")).toBeInTheDocument();
  });

  it("creates and deploys the app, then opens it", async () => {
    vi.mocked(createApplication).mockResolvedValue(makeApp());
    vi.mocked(deploy).mockResolvedValue({ deploymentId: "d2", status: "QUEUED" });
    await walkToReview();
    expect(screen.getAllByText("http://hello.localhost:8080").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "Create and deploy" }));
    expect(createApplication).toHaveBeenCalledWith("p1", {
      name: "hello",
      image: "nginx:1.29-alpine",
      containerPort: 80,
      resources: { cpuMillicores: 100, memoryMiB: 128 },
    });
    expect(deploy).toHaveBeenCalledWith(makeApp().id);
    expect(router.push).toHaveBeenCalledWith(`/apps/${makeApp().id}`);
  });

  it("returns to the field the API rejected", async () => {
    vi.mocked(createApplication).mockImplementation(async () => {
      throw new ApiError(409, "SLUG_TAKEN", "Taken", [
        { path: "slug", message: "That name is taken." },
      ]);
    });
    await walkToReview();
    await userEvent.click(screen.getByRole("button", { name: "Create and deploy" }));
    expect(await screen.findByText("That name is taken.")).toBeInTheDocument();
    expect(screen.getByLabelText("Application name")).toHaveAttribute("aria-invalid", "true");
  });

  describe("from a GitHub repository", () => {
    const installation = {
      id: "inst-1",
      githubInstallationId: "77",
      accountLogin: "octo",
      accountType: "User",
      suspended: false,
      createdAt: "2026-12-01T10:00:00.000Z",
    };

    function connected() {
      vi.mocked(github.getGithubStatus).mockResolvedValue({ configured: true, appSlug: "mp" });
      vi.mocked(github.listInstallations).mockResolvedValue({ items: [installation] });
      vi.mocked(github.listRepositories).mockResolvedValue({
        items: [{ id: "42", fullName: "octo/hello", defaultBranch: "trunk", private: false }],
      });
    }

    async function walkGithubToReview() {
      renderWithShell(<CreateAppWizard projectId="p1" projectName="Demo Shop" />);
      await userEvent.click(screen.getByRole("button", { name: /GitHub repository/ }));
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await userEvent.selectOptions(await screen.findByLabelText("Repository"), "42");
      expect(screen.getByLabelText("Branch")).toHaveValue("trunk");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await userEvent.type(screen.getByLabelText("Application name"), "hello");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    }

    it("creates the app from the repository and doesn't deploy it yet", async () => {
      connected();
      vi.mocked(createApplication).mockResolvedValue(makeApp());
      vi.mocked(deploy).mockClear();
      await walkGithubToReview();

      expect(screen.getByText("octo/hello · trunk")).toBeInTheDocument();
      expect(screen.getByText(/Deploys after the next successful build/)).toBeInTheDocument();
      expect(screen.queryByLabelText("Deploy right away")).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Create application" }));
      expect(createApplication).toHaveBeenCalledWith("p1", {
        name: "hello",
        github: { installationId: "inst-1", repositoryId: "42", branch: "trunk" },
        containerPort: 80,
        resources: { cpuMillicores: 100, memoryMiB: 128 },
      });
      expect(deploy).not.toHaveBeenCalled();
    });

    it("returns to the branch when GitHub doesn't have it", async () => {
      connected();
      vi.mocked(createApplication).mockImplementation(async () => {
        throw new ApiError(400, "BRANCH_NOT_FOUND", "That branch doesn't exist in the repository.");
      });
      await walkGithubToReview();
      await userEvent.click(screen.getByRole("button", { name: "Create application" }));

      expect(
        await screen.findByText("That branch doesn't exist in the repository."),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Branch")).toHaveAttribute("aria-invalid", "true");
    });

    it("asks to connect GitHub when no installation is linked", async () => {
      vi.mocked(github.getGithubStatus).mockResolvedValue({ configured: true, appSlug: "mp" });
      vi.mocked(github.listInstallations).mockResolvedValue({ items: [] });
      renderWithShell(<CreateAppWizard projectId="p1" projectName="Demo Shop" />);
      await userEvent.click(screen.getByRole("button", { name: /GitHub repository/ }));
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));

      expect(await screen.findByRole("button", { name: "Connect GitHub" })).toBeInTheDocument();
    });

    it("says when the server has no GitHub App", async () => {
      vi.mocked(github.getGithubStatus).mockResolvedValue({ configured: false, appSlug: null });
      renderWithShell(<CreateAppWizard projectId="p1" projectName="Demo Shop" />);
      await userEvent.click(screen.getByRole("button", { name: /GitHub repository/ }));
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));

      expect(await screen.findByText(/GitHub isn.t set up on this server/)).toBeInTheDocument();
    });
  });
});
