import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../src/lib/api/api-error";
import { makeApp, makeGithubApp } from "../../helpers/fixtures";
import { navigationMock, router } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
const saveEnvVars = vi.fn();
const deploy = vi.fn();
vi.mock("../../../src/lib/api/env-vars", () => ({
  saveEnvVars: (...args: unknown[]) => saveEnvVars(...args),
}));
vi.mock("../../../src/lib/api/deployments", () => ({
  deploy: (...args: unknown[]) => deploy(...args),
}));
const { EnvVarsEditor } = await import("../../../src/components/applications/env-vars-editor");

afterEach(() => {
  saveEnvVars.mockReset();
  deploy.mockReset();
  router.push.mockReset();
});

const variables = [
  { name: "LOG_FORMAT", secret: false, value: "json", updatedAt: "t" },
  { name: "DATABASE_URL", secret: true, value: null, updatedAt: "t" },
];

describe("EnvVarsEditor", () => {
  it("shows plain values, masks secrets, and starts clean", () => {
    renderWithShell(<EnvVarsEditor app={makeApp()} variables={variables} deploying={false} />);
    expect(screen.getByLabelText("Value for LOG_FORMAT")).toHaveValue("json");
    expect(screen.getByLabelText("DATABASE_URL is set")).toHaveTextContent("••••••••");
    expect(screen.queryByLabelText("Value for DATABASE_URL")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save and deploy" })).toBeDisabled();
  });

  it("adds a secret, keeps the untouched one, saves, then deploys", async () => {
    saveEnvVars.mockResolvedValue({ variables: [] });
    deploy.mockResolvedValue({ deploymentId: "d", status: "QUEUED" });
    const app = makeApp();
    renderWithShell(<EnvVarsEditor app={app} variables={variables} deploying={false} />);

    await userEvent.click(screen.getByRole("button", { name: "Add variable" }));
    await userEvent.type(screen.getByLabelText("New variable name"), "api_key");
    await userEvent.type(screen.getByLabelText("New variable value"), "s3cret");
    await userEvent.click(screen.getByLabelText("Secret"));
    expect(screen.getByLabelText("New variable value")).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await userEvent.click(screen.getByRole("button", { name: "Save and deploy" }));

    expect(saveEnvVars).toHaveBeenCalledWith(app.id, [
      { name: "LOG_FORMAT", secret: false, value: "json" },
      { name: "DATABASE_URL", secret: true, keep: true },
      { name: "API_KEY", secret: true, value: "s3cret" },
    ]);
    expect(deploy).toHaveBeenCalledWith(app.id, {});
    expect(router.push).toHaveBeenCalledWith(`/apps/${app.id}`);
  });

  it("replaces a secret with a new value and removes a variable", async () => {
    saveEnvVars.mockResolvedValue({ variables: [] });
    deploy.mockResolvedValue({});
    renderWithShell(<EnvVarsEditor app={makeApp()} variables={variables} deploying={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Replace" }));
    await userEvent.type(screen.getByLabelText("Value for DATABASE_URL"), "postgres://new");
    await userEvent.click(screen.getByRole("button", { name: "Remove LOG_FORMAT" }));
    await userEvent.click(screen.getByRole("button", { name: "Save and deploy" }));
    expect(saveEnvVars).toHaveBeenCalledWith(expect.any(String), [
      { name: "DATABASE_URL", secret: true, value: "postgres://new" },
    ]);
  });

  it("refuses a bad or reserved name before saving", async () => {
    renderWithShell(<EnvVarsEditor app={makeApp()} variables={variables} deploying={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Add variable" }));
    await userEvent.type(screen.getByLabelText("New variable name"), "MINIPAAS_X");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("Names starting with MINIPAAS_ are reserved.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("New variable name"));
    await userEvent.type(screen.getByLabelText("New variable name"), "LOG_FORMAT");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("LOG_FORMAT already exists.")).toBeInTheDocument();
  });

  it("shows the API's message next to the variable it's about", async () => {
    saveEnvVars.mockRejectedValue(
      new ApiError(400, "VALIDATION_FAILED", "bad", [
        { path: "variables.0.value", message: "Value must be at most 8 KiB" },
      ]),
    );
    renderWithShell(<EnvVarsEditor app={makeApp()} variables={variables} deploying={false} />);
    await userEvent.type(screen.getByLabelText("Value for LOG_FORMAT"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save and deploy" }));
    expect(await screen.findByText("Value must be at most 8 KiB")).toBeInTheDocument();
    expect(deploy).not.toHaveBeenCalled();
  });

  it("only saves for a never-deployed app or while a deployment runs", async () => {
    saveEnvVars.mockResolvedValue({ variables: [] });
    const { unmount } = renderWithShell(
      <EnvVarsEditor app={makeApp({ latestDeployment: null })} variables={[]} deploying={false} />,
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    unmount();

    renderWithShell(<EnvVarsEditor app={makeApp()} variables={variables} deploying />);
    expect(screen.getByText(/saved changes apply with the next deploy/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Value for LOG_FORMAT"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(saveEnvVars).toHaveBeenCalled();
    expect(deploy).not.toHaveBeenCalled();
  });

  it("redeploys a GitHub app's current pinned image", async () => {
    saveEnvVars.mockResolvedValue({ variables: [] });
    deploy.mockResolvedValue({});
    const app = makeGithubApp();
    renderWithShell(<EnvVarsEditor app={app} variables={variables} deploying={false} />);
    await userEvent.type(screen.getByLabelText("Value for LOG_FORMAT"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save and deploy" }));
    expect(deploy).toHaveBeenCalledWith(app.id, { image: app.latestDeployment!.image });
  });

  it("keeps the save when the deploy is refused because one is running", async () => {
    saveEnvVars.mockResolvedValue({ variables: [] });
    deploy.mockRejectedValue(new ApiError(409, "DEPLOYMENT_IN_PROGRESS", "busy"));
    renderWithShell(<EnvVarsEditor app={makeApp()} variables={variables} deploying={false} />);
    await userEvent.type(screen.getByLabelText("Value for LOG_FORMAT"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save and deploy" }));
    expect(await screen.findByText("Saved. They apply with the next deploy")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("is read-only for someone who isn't the owner", () => {
    renderWithShell(
      <EnvVarsEditor
        app={makeApp()}
        variables={variables}
        deploying={false}
        readOnlyReason="Only the project owner can do this."
      />,
    );
    const list = screen.getByText("LOG_FORMAT").closest("div")!.parentElement!;
    expect(within(list).getByText("json")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Only the project owner can do this.")).toBeInTheDocument();
  });
});
