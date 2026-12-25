import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SignInCard } from "../../../src/components/auth/sign-in-card";

describe("SignInCard", () => {
  it("links to the API's GitHub sign-in through the proxy", () => {
    render(<SignInCard error={null} />);
    expect(screen.getByRole("link", { name: "Sign in with GitHub" })).toHaveAttribute(
      "href",
      "/api/v1/auth/github/start",
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows why the last sign-in failed", () => {
    render(<SignInCard error="This account is disabled." signedOut />);
    expect(screen.getByRole("alert")).toHaveTextContent("This account is disabled.");
    expect(screen.queryByText("You're signed out.")).toBeNull();
  });

  it("confirms sign-out", () => {
    render(<SignInCard error={null} signedOut />);
    expect(screen.getByRole("status")).toHaveTextContent("You're signed out.");
  });
});
