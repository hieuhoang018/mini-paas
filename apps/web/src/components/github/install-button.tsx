"use client";

import { GitBranch } from "lucide-react";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { getInstallUrl } from "@/lib/api/github";
import { ErrorNotice } from "../ui/error-notice";

/** Fetches a fresh signed install link, then sends the browser to GitHub. */
export function InstallButton({
  label = "Install GitHub App",
  variant = "primary",
}: {
  label?: string;
  variant?: "primary" | "ghost";
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function install() {
    setPending(true);
    setError(null);
    try {
      const { url } = await getInstallUrl();
      window.location.assign(url);
    } catch (err) {
      setError(isApiError(err) ? err.message : "Couldn't start the GitHub install.");
      setPending(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 8, justifyItems: "start" }}>
      <button
        type="button"
        className="button"
        data-variant={variant}
        onClick={install}
        disabled={pending}
      >
        <GitBranch size={14} aria-hidden="true" />
        {pending ? "Opening GitHub…" : label}
      </button>
      <ErrorNotice message={error} />
    </div>
  );
}
