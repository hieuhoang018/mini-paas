import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../src/lib/api/api-error";
import { navigationMock } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
const createInvite = vi.fn();
vi.mock("../../../src/lib/api/users", () => ({
  createInvite: (...args: unknown[]) => createInvite(...args),
}));
const { InviteUserButton } = await import("../../../src/components/users/invite-dialog");

afterEach(() => createInvite.mockReset());

describe("InviteUserButton", () => {
  it("invites by GitHub username with the chosen role", async () => {
    createInvite.mockResolvedValue({ githubLogin: "grace" });
    renderWithShell(<InviteUserButton />);
    await userEvent.click(screen.getByRole("button", { name: "Invite user" }));
    await userEvent.type(screen.getByLabelText("GitHub username"), "@grace");
    await userEvent.selectOptions(screen.getByLabelText("Role"), "ADMIN");
    await userEvent.click(screen.getByRole("button", { name: "Send invite" }));
    expect(createInvite).toHaveBeenCalledWith({ githubLogin: "grace", role: "ADMIN" });
  });

  it("explains why an invite was refused", async () => {
    createInvite.mockRejectedValue(new ApiError(400, "GITHUB_USER_NOT_FOUND", "raw"));
    renderWithShell(<InviteUserButton />);
    await userEvent.click(screen.getByRole("button", { name: "Invite user" }));
    await userEvent.type(screen.getByLabelText("GitHub username"), "nobody");
    await userEvent.click(screen.getByRole("button", { name: "Send invite" }));
    expect(await screen.findByText("No GitHub user has that username.")).toBeInTheDocument();
  });
});
