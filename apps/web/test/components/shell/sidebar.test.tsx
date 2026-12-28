import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithShell } from "../../helpers/render";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("../../../src/lib/api/platform", () => ({
  getClusterStatus: vi.fn().mockResolvedValue({ status: "connected" }),
}));

const { Sidebar } = await import("../../../src/components/shell/sidebar");

const me = {
  id: "u1",
  name: "admin@local",
  email: "admin@local",
  role: "ADMIN" as const,
  githubLogin: null,
  authMode: "dev" as const,
  limits: { projectsPerUser: 5, appsPerProject: 10 },
};

describe("Sidebar", () => {
  it("links to Projects and GitHub only, without listing projects", () => {
    renderWithShell(<Sidebar me={{ ...me, role: "DEVELOPER" }} />);
    const nav = screen.getByRole("navigation");
    const links = Array.from(nav.querySelectorAll("a")).map((a) => a.textContent);
    expect(links).toEqual(["Projects", "GitHub"]);
  });

  it.each(["/", "/projects/p1", "/projects/p1/settings", "/apps/a1/builds"])(
    "keeps Projects current on %s",
    (path) => {
      pathname = path;
      renderWithShell(<Sidebar me={me} />);
      expect(screen.getByRole("link", { name: "Projects" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      expect(screen.getByRole("link", { name: "GitHub" })).not.toHaveAttribute("aria-current");
    },
  );

  it("marks GitHub current on GitHub pages", () => {
    pathname = "/github/setup";
    renderWithShell(<Sidebar me={me} />);
    expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Projects" })).not.toHaveAttribute("aria-current");
  });

  it("adds Users for admins signed in with GitHub, not for developers", () => {
    pathname = "/users";
    const github = { ...me, githubLogin: "ada", authMode: "github" as const };
    const { unmount } = renderWithShell(<Sidebar me={github} />);
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
    unmount();
    renderWithShell(<Sidebar me={{ ...github, role: "DEVELOPER" }} />);
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
  });

  it("adds Overview for admins only", () => {
    pathname = "/admin";
    const { unmount } = renderWithShell(<Sidebar me={me} />);
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    unmount();
    renderWithShell(<Sidebar me={{ ...me, role: "DEVELOPER" }} />);
    expect(screen.queryByRole("link", { name: "Overview" })).toBeNull();
  });
});
