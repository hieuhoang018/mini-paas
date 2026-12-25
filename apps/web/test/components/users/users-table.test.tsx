import type { UserSummaryDto } from "@minipaas/contracts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../src/lib/api/api-error";
import { navigationMock, router } from "../../helpers/next-navigation";
import { renderWithShell } from "../../helpers/render";

vi.mock("next/navigation", () => navigationMock());
const updateUser = vi.fn();
vi.mock("../../../src/lib/api/users", () => ({
  updateUser: (...args: unknown[]) => updateUser(...args),
}));
const { UsersTable } = await import("../../../src/components/users/users-table");

const user = (over: Partial<UserSummaryDto>): UserSummaryDto => ({
  id: "u1",
  name: "Ada",
  email: null,
  role: "ADMIN",
  githubLogin: "ada",
  disabled: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  lastSignInAt: null,
  ...over,
});

const users = [
  user({}),
  user({ id: "u2", name: "Grace", role: "DEVELOPER", githubLogin: "grace" }),
  user({ id: "u3", name: "admin@localhost", githubLogin: null, disabled: true }),
];

afterEach(() => updateUser.mockReset());

const rowOf = (name: string) => screen.getByRole("cell", { name: new RegExp(name) }).closest("tr")!;

describe("UsersTable", () => {
  it("shows handles, status, and no actions on your own row", () => {
    renderWithShell(<UsersTable users={users} meId="u1" />);
    expect(within(rowOf("Ada")).getByText("You")).toBeInTheDocument();
    expect(within(rowOf("Ada")).queryByRole("button")).toBeNull();
    expect(within(rowOf("admin@localhost")).getByText("Local admin")).toBeInTheDocument();
    expect(within(rowOf("admin@localhost")).getByText("Disabled")).toBeInTheDocument();
    expect(within(rowOf("Grace")).getByText("@grace")).toBeInTheDocument();
    expect(within(rowOf("Grace")).getByText("Never")).toBeInTheDocument();
  });

  it("changes roles and enables users", async () => {
    updateUser.mockResolvedValue({});
    renderWithShell(<UsersTable users={users} meId="u1" />);
    await userEvent.click(within(rowOf("Grace")).getByRole("button", { name: "Make admin" }));
    expect(updateUser).toHaveBeenCalledWith("u2", { role: "ADMIN" });
    await userEvent.click(within(rowOf("admin@localhost")).getByRole("button", { name: "Enable" }));
    expect(updateUser).toHaveBeenCalledWith("u3", { disabled: false });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("asks before disabling, and explains a refusal", async () => {
    updateUser.mockRejectedValue(new ApiError(409, "LAST_ADMIN", "raw"));
    renderWithShell(<UsersTable users={users} meId="u1" />);
    await userEvent.click(within(rowOf("Grace")).getByRole("button", { name: "Disable" }));
    expect(updateUser).not.toHaveBeenCalled();
    expect(screen.getByText(/signed out everywhere/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Disable user" }));
    expect(updateUser).toHaveBeenCalledWith("u2", { disabled: true });
    expect(
      await screen.findByText("MiniPaaS needs at least one active admin."),
    ).toBeInTheDocument();
  });
});
