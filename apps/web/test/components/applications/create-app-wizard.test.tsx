import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeApp } from "../../helpers/fixtures";
import { navigationMock, router } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
vi.mock("../../../src/lib/api/applications", () => ({ createApplication: vi.fn() }));
vi.mock("../../../src/lib/api/deployments", () => ({ deploy: vi.fn() }));

const { createApplication } = await import("../../../src/lib/api/applications");
const { deploy } = await import("../../../src/lib/api/deployments");
const { CreateAppWizard, validateStep } =
  await import("../../../src/components/applications/create-app-wizard");
const { ApiError } = await import("../../../src/lib/api/api-error");

const valid = {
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
  it("offers GitHub as not available yet", () => {
    renderWithShell(<CreateAppWizard projectId="p1" projectName="Demo Shop" />);
    expect(screen.getByRole("button", { name: /GitHub repository/ })).toBeDisabled();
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
});
