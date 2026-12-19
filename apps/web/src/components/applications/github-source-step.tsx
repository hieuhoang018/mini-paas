"use client";

import type { GithubInstallationDto, GithubRepositoryDto } from "@minipaas/contracts";
import { useEffect, useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { getGithubStatus, listInstallations, listRepositories } from "@/lib/api/github";
import { InstallButton } from "../github/install-button";
import { ErrorNotice } from "../ui/error-notice";
import { Field } from "../ui/field";
import { Skeleton } from "../ui/skeleton";

export interface GithubSourceValues {
  installationId: string;
  repositoryId: string;
  /** "owner/name", for the review step. */
  repository: string;
  branch: string;
}

export type GithubSourceErrors = Partial<Record<"repositoryId" | "branch", string>>;

export const emptyGithubSource: GithubSourceValues = {
  installationId: "",
  repositoryId: "",
  repository: "",
  branch: "",
};

type Load<T> =
  { state: "loading" } | { state: "ok"; value: T } | { state: "error"; message: string };

const failed = (err: unknown, fallback: string) =>
  ({ state: "error", message: isApiError(err) ? err.message : fallback }) as const;

/** Lists usable installations, a repository picker, and the branch builds come from. */
export function GithubSourceStep({
  value,
  onChange,
  errors,
}: {
  value: GithubSourceValues;
  onChange: (next: GithubSourceValues) => void;
  errors: GithubSourceErrors;
}) {
  const [installations, setInstallations] = useState<
    Load<{ configured: boolean; items: GithubInstallationDto[] }>
  >({ state: "loading" });
  // Keyed by installation, so switching accounts shows "loading" without an extra render.
  const [loaded, setLoaded] = useState<{
    installationId: string;
    result: Load<GithubRepositoryDto[]>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await getGithubStatus();
      const items = status.configured
        ? (await listInstallations()).items.filter((i) => !i.suspended)
        : [];
      return { configured: status.configured, items };
    })()
      .then((v) => !cancelled && setInstallations({ state: "ok", value: v }))
      .catch((err) => !cancelled && setInstallations(failed(err, "Couldn't load GitHub.")));
    return () => {
      cancelled = true;
    };
  }, []);

  // Pick the only installation without asking.
  const usable = installations.state === "ok" ? installations.value.items : [];
  const onlyInstallation = usable.length === 1 ? usable[0]!.id : "";
  useEffect(() => {
    if (onlyInstallation && !value.installationId) {
      onChange({ ...emptyGithubSource, installationId: onlyInstallation });
    }
  }, [onlyInstallation, value.installationId, onChange]);

  useEffect(() => {
    if (!value.installationId) return;
    const installationId = value.installationId;
    let cancelled = false;
    listRepositories(installationId)
      .then(
        (res) =>
          !cancelled && setLoaded({ installationId, result: { state: "ok", value: res.items } }),
      )
      .catch(
        (err) =>
          !cancelled &&
          setLoaded({ installationId, result: failed(err, "Couldn't load repositories.") }),
      );
    return () => {
      cancelled = true;
    };
  }, [value.installationId]);

  if (installations.state === "loading") {
    return (
      <div className="stack" aria-busy="true">
        <Skeleton height={34} />
        <Skeleton height={34} />
      </div>
    );
  }
  if (installations.state === "error") return <ErrorNotice message={installations.message} />;
  if (!installations.value.configured) {
    return (
      <p className="notice">
        <span>
          GitHub isn&apos;t set up on this server. See <code>docs/github.md</code> to add a GitHub
          App.
        </span>
      </p>
    );
  }
  if (usable.length === 0) {
    return (
      <div className="stack" style={{ gap: 12, justifyItems: "start" }}>
        <p className="muted" style={{ margin: 0 }}>
          Connect GitHub to deploy from a repository.
        </p>
        <InstallButton label="Connect GitHub" />
      </div>
    );
  }

  const repos: Load<GithubRepositoryDto[]> | null = !value.installationId
    ? null
    : loaded?.installationId === value.installationId
      ? loaded.result
      : { state: "loading" };
  const repoList = repos?.state === "ok" ? repos.value : [];
  function pickRepository(id: string) {
    const repo = repoList.find((r) => r.id === id);
    onChange({
      ...value,
      repositoryId: id,
      repository: repo?.fullName ?? "",
      branch: repo?.defaultBranch ?? "",
    });
  }

  return (
    <div className="stack">
      {usable.length > 1 && (
        <div className="field">
          <label htmlFor="installationId">GitHub account</label>
          <select
            id="installationId"
            className="select"
            value={value.installationId}
            onChange={(e) => onChange({ ...emptyGithubSource, installationId: e.target.value })}
          >
            <option value="">Choose an account…</option>
            {usable.map((i) => (
              <option key={i.id} value={i.id}>
                {i.accountLogin}
              </option>
            ))}
          </select>
        </div>
      )}

      {repos?.state === "loading" && <Skeleton height={34} />}
      {repos?.state === "error" && <ErrorNotice message={repos.message} />}
      {repos?.state === "ok" &&
        (repoList.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No repositories are shared with the App. Choose some on the GitHub page.
          </p>
        ) : (
          <div className="field">
            <label htmlFor="repositoryId">Repository</label>
            <select
              id="repositoryId"
              className="select mono"
              style={{ width: "100%" }}
              value={value.repositoryId}
              onChange={(e) => pickRepository(e.target.value)}
              aria-invalid={errors.repositoryId ? true : undefined}
              aria-describedby={errors.repositoryId ? "repositoryId-error" : undefined}
            >
              <option value="">Choose a repository…</option>
              {repoList.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fullName}
                  {r.private ? " (private)" : ""}
                </option>
              ))}
            </select>
            {errors.repositoryId && (
              <p id="repositoryId-error" className="field-error">
                {errors.repositoryId}
              </p>
            )}
          </div>
        ))}

      {value.repositoryId && (
        <Field
          label="Branch"
          name="branch"
          mono
          value={value.branch}
          onChange={(e) => onChange({ ...value, branch: e.target.value })}
          error={errors.branch}
          hint="Builds on other branches are ignored."
          spellCheck={false}
        />
      )}

      <p className="hint" style={{ margin: 0 }}>
        Builds come from <code>.github/workflows/minipaas.yml</code>. The workflow must push{" "}
        <code>ghcr.io/&lt;owner&gt;/&lt;repo&gt;:&lt;commit sha&gt;</code>, and the package must be
        public. See <code>docs/github.md</code>.
      </p>
    </div>
  );
}
