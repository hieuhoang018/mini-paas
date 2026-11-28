import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDelete } from "../../../src/components/ui/confirm-delete";
import { ApiError } from "../../../src/lib/api/api-error";

describe("ConfirmDelete", () => {
  it("enables the button only once the slug is typed exactly", async () => {
    const onConfirm = vi.fn(async () => undefined);
    render(
      <ConfirmDelete noun="application" slug="hello" consequence="Gone." onConfirm={onConfirm} />,
    );
    const button = screen.getByRole("button", { name: "Delete application" });
    expect(button).toBeDisabled();

    await userEvent.type(screen.getByLabelText("Type hello to confirm"), "hell");
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Type hello to confirm"), "o");
    await userEvent.click(button);
    expect(onConfirm).toHaveBeenCalledWith("hello");
  });

  it("shows the API's message when deleting fails", async () => {
    const onConfirm = vi.fn(async () => {
      throw new ApiError(409, "DEPLOYMENT_IN_PROGRESS", "A deployment is in progress.");
    });
    render(
      <ConfirmDelete noun="application" slug="hello" consequence="Gone." onConfirm={onConfirm} />,
    );
    await userEvent.type(screen.getByLabelText("Type hello to confirm"), "hello");
    await userEvent.click(screen.getByRole("button", { name: "Delete application" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A deployment is in progress.");
  });

  it("explains why deleting is blocked", () => {
    render(
      <ConfirmDelete
        noun="project"
        slug="shop"
        consequence="Gone."
        blockedReason="Delete this project's 2 apps first."
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText("Delete this project's 2 apps first.")).toBeInTheDocument();
    expect(screen.getByLabelText("Type shop to confirm")).toBeDisabled();
  });
});
