import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { APP_ID, makeDeployment } from "../../helpers/fixtures";
import { navigationMock } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
const { FailurePanel } = await import("../../../src/components/deployments/failure-panel");

describe("FailurePanel", () => {
  const failed = makeDeployment({
    status: "FAILED",
    error: { code: "IMAGE_PULL_FAILED", message: "The image couldn't be pulled." },
  });

  it("shows the code, the safe message, and what to try", () => {
    renderWithShell(<FailurePanel applicationId={APP_ID} deployment={failed} canRetry />);
    expect(screen.getByText("IMAGE_PULL_FAILED")).toBeInTheDocument();
    expect(screen.getByText("The image couldn't be pulled.")).toBeInTheDocument();
    expect(screen.getByText(/image is public/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry deployment" })).toBeInTheDocument();
  });

  it("hides retry while the app is busy and renders nothing without an error", () => {
    const { container } = renderWithShell(
      <FailurePanel applicationId={APP_ID} deployment={failed} canRetry={false} />,
    );
    expect(screen.queryByRole("button", { name: "Retry deployment" })).not.toBeInTheDocument();
    container.remove();
    renderWithShell(<FailurePanel applicationId={APP_ID} deployment={makeDeployment()} canRetry />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
