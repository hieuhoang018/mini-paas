import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "../../../src/components/ui/status-badge";

describe("StatusBadge", () => {
  it("shows the word, not only the colour", () => {
    render(<StatusBadge label="Failed" tone="failed" />);
    expect(screen.getByText("Failed")).toHaveAttribute("data-tone", "failed");
  });
});
