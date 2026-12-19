import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeApp, makeGithubApp } from "../../helpers/fixtures";
import { navigationMock } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
vi.mock("../../../src/lib/api/deployments", () => ({ deploy: vi.fn() }));

const { deploy } = await import("../../../src/lib/api/deployments");
const { SettingsForm, changedSettings } =
  await import("../../../src/components/applications/settings-form");

const app = makeApp({ healthCheckPath: "/healthz" });
const values = {
  image: app.image,
  containerPort: "80",
  healthCheckPath: "/healthz",
  cpuMillicores: "100",
  memoryMiB: "128",
};

describe("changedSettings", () => {
  it("sends only what changed", () => {
    expect(changedSettings(app, values)).toEqual({});
    expect(changedSettings(app, { ...values, memoryMiB: "256" })).toEqual({
      resources: { cpuMillicores: 100, memoryMiB: 256 },
    });
    expect(changedSettings(app, { ...values, healthCheckPath: " " })).toEqual({
      healthCheckPath: null,
    });
  });
});

describe("SettingsForm", () => {
  it("saves by deploying the changed settings", async () => {
    vi.mocked(deploy).mockResolvedValue({ deploymentId: "d2", status: "QUEUED" });
    renderWithShell(<SettingsForm app={app} />);
    const save = screen.getByRole("button", { name: "Save and deploy" });
    expect(save).toBeDisabled();

    await userEvent.clear(screen.getByLabelText("Container port"));
    await userEvent.type(screen.getByLabelText("Container port"), "8080");
    await userEvent.click(save);
    expect(deploy).toHaveBeenCalledWith(app.id, { containerPort: 8080 });
  });

  it("can't save during a deployment", async () => {
    renderWithShell(<SettingsForm app={app} locked="Wait for the current deployment to finish." />);
    await userEvent.type(screen.getByLabelText("Image"), "x");
    expect(screen.getByRole("button", { name: "Save and deploy" })).toBeDisabled();
    expect(screen.getByText("Wait for the current deployment to finish.")).toBeInTheDocument();
  });
});

describe("SettingsForm for a GitHub app", () => {
  it("shows the image read-only and redeploys the current pinned image with the changes", async () => {
    vi.mocked(deploy).mockClear();
    vi.mocked(deploy).mockResolvedValue({ deploymentId: "d2", status: "QUEUED" });
    const app = makeGithubApp();
    renderWithShell(<SettingsForm app={app} />);
    expect(screen.getByLabelText("Image")).toHaveAttribute("readonly");

    await userEvent.clear(screen.getByLabelText("Container port"));
    await userEvent.type(screen.getByLabelText("Container port"), "8080");
    await userEvent.click(screen.getByRole("button", { name: "Save and deploy" }));
    expect(deploy).toHaveBeenCalledWith(app.id, {
      containerPort: 8080,
      image: app.latestDeployment!.image,
    });
  });

  it("can't save before a build was deployed", () => {
    renderWithShell(<SettingsForm app={makeGithubApp({ latestDeployment: null })} />);
    expect(
      screen.getByText("Settings can be changed once a build is deployed."),
    ).toBeInTheDocument();
  });
});
