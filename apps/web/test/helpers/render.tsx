import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { ShellProvider } from "../../src/components/shell/shell-context";
import { ToastProvider } from "../../src/components/ui/toast";

/** Renders inside the providers the shell gives every page. */
export function renderWithShell(ui: ReactElement) {
  return render(
    <ShellProvider>
      <ToastProvider>{ui}</ToastProvider>
    </ShellProvider>,
  );
}
