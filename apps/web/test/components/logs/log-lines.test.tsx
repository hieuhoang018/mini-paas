import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LogLines } from "../../../src/components/logs/log-lines";

describe("LogLines", () => {
  it("highlights every match, ignoring case", () => {
    const { container } = render(
      <LogLines lines={["GET / 200", "get /health 200"]} query="get" empty="-" />,
    );
    expect(container.querySelectorAll("mark")).toHaveLength(2);
  });

  it("explains an empty log", () => {
    render(<LogLines lines={[]} empty="No output yet." />);
    expect(screen.getByText("No output yet.")).toBeInTheDocument();
  });
});
