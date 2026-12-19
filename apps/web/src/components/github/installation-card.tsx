"use client";

import type { GithubInstallationDto, GithubRepositoryDto } from "@minipaas/contracts";
import { ExternalLink, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { listRepositories } from "@/lib/api/github";
import { repositoryUrl } from "@/lib/format/commits";
import { installationSettingsUrl } from "@/lib/format/github";
import { ErrorNotice } from "../ui/error-notice";
import { RelativeTime } from "../ui/relative-time";
import { Skeleton } from "../ui/skeleton";
import { StatusBadge } from "../ui/status-badge";
import styles from "./installation-card.module.css";

type Repos =
  | { state: "loading" }
  | { state: "ok"; items: GithubRepositoryDto[] }
  | { state: "error"; message: string };

/** One linked installation and the repositories it shares (loaded from GitHub on view). */
export function InstallationCard({ installation }: { installation: GithubInstallationDto }) {
  const [repos, setRepos] = useState<Repos>(
    installation.suspended ? { state: "ok", items: [] } : { state: "loading" },
  );

  useEffect(() => {
    if (installation.suspended) return;
    let cancelled = false;
    listRepositories(installation.id)
      .then((res) => !cancelled && setRepos({ state: "ok", items: res.items }))
      .catch(
        (err) =>
          !cancelled &&
          setRepos({
            state: "error",
            message: isApiError(err) ? err.message : "Couldn't load repositories.",
          }),
      );
    return () => {
      cancelled = true;
    };
  }, [installation.id, installation.suspended]);

  const headingId = `installation-${installation.id}`;
  return (
    <section className="card stack" aria-labelledby={headingId}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div>
          <h2 id={headingId} className="section-title row">
            {installation.accountLogin}
            <StatusBadge
              {...(installation.suspended
                ? { label: "Suspended", tone: "removing" as const }
                : { label: "Connected", tone: "ok" as const })}
            />
          </h2>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            {installation.accountType} · linked <RelativeTime iso={installation.createdAt} />
          </p>
        </div>
        <a
          href={installationSettingsUrl(installation)}
          target="_blank"
          rel="noreferrer"
          className="button"
          data-size="sm"
        >
          Manage on GitHub <ExternalLink size={12} aria-hidden="true" />
        </a>
      </div>

      {installation.suspended ? (
        <p className="notice" data-tone="removing">
          <span>
            The App is suspended on this account, so its apps don&apos;t build. Unsuspend it on
            GitHub.
          </span>
        </p>
      ) : repos.state === "loading" ? (
        <div className="stack" style={{ gap: 8 }} aria-busy="true">
          <Skeleton height={18} />
          <Skeleton height={18} />
        </div>
      ) : repos.state === "error" ? (
        <ErrorNotice message={repos.message} />
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          <h3 className="field-label">Repositories ({repos.items.length})</h3>
          {repos.items.length === 0 ? (
            <p className="muted small">
              No repositories are shared. Choose some with &quot;Manage on GitHub&quot;.
            </p>
          ) : (
            <ul className={styles.repos}>
              {repos.items.map((repo) => (
                <li key={repo.id}>
                  <a
                    href={repositoryUrl(repo.fullName)}
                    target="_blank"
                    rel="noreferrer"
                    className="mono"
                  >
                    {repo.fullName}
                  </a>
                  {repo.private && (
                    <span className="chip">
                      <Lock size={11} aria-hidden="true" /> Private
                    </span>
                  )}
                  <span className="muted small mono">{repo.defaultBranch}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
