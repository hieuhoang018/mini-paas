import type { RecentFailureDto } from "@minipaas/contracts";
import Link from "next/link";
import { RelativeTime } from "../ui/relative-time";
import styles from "./overview.module.css";

/** The latest failed deployments, with their error codes. */
export function RecentFailures({ failures }: { failures: RecentFailureDto[] }) {
  return (
    <section className="card" aria-labelledby="failures-heading">
      <h2 id="failures-heading" className="section-title" style={{ marginBottom: 16 }}>
        Recent deployment failures
      </h2>
      {failures.length === 0 ? (
        <p className="muted small">No failed deployments.</p>
      ) : (
        <ul className={styles.list}>
          {failures.map((f) => (
            <li key={f.deploymentId}>
              <Link href={`/apps/${f.applicationId}/deploys/${f.deploymentId}`}>
                {f.projectName} / {f.applicationName}
              </Link>
              <span className="row" style={{ gap: 8 }}>
                <span className="mono small">{f.errorCode ?? "FAILED"}</span>
                <span className="muted small">
                  <RelativeTime iso={f.finishedAt} />
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
