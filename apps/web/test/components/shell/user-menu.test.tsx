import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const signOut = vi.fn();
vi.mock("../../../src/lib/api/auth", () => ({ signOut: () => signOut() }));
const { UserMenu } = await import("../../../src/components/shell/user-menu");

const base = {
  id: "u1",
  name: "Ada Lovelace",
  email: null,
  role: "ADMIN" as const,
  limits: { projectsPerUser: 5, appsPerProject: 10 },
};

afterEach(() => {
  signOut.mockReset();
  vi.unstubAllGlobals();
});

describe("UserMenu", () => {
  it("shows the dev mode badge and no sign-out in dev mode", () => {
    render(<UserMenu me={{ ...base, githubLogin: null, authMode: "dev" }} />);
    expect(screen.getByText("Dev mode")).toBeInTheDocument();
    expect(screen.getByText("Everyone is the local admin")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("signs out from the menu and lands on sign-in", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    signOut.mockResolvedValue(undefined);
    render(<UserMenu me={{ ...base, githubLogin: "ada", authMode: "github" }} />);

    expect(screen.getByText("Admin")).toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: /Ada Lovelace/ });
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));

    expect(signOut).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith("/sign-in?signed_out=1");
  });

  it("closes on Escape", async () => {
    render(
      <UserMenu me={{ ...base, role: "DEVELOPER", githubLogin: "ada", authMode: "github" }} />,
    );
    expect(screen.queryByText("Admin")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Ada Lovelace/ }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
