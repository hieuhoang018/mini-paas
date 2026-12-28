import type { RecentJobDto } from "@minipaas/contracts";
import Link from "next/link";
import { jobKindLabel, jobStatusView } from "@/lib/format/overview";
import { EmptyState } from "../ui/empty-state";
import { RelativeTime } from "../ui/relative-time";
import { StatusBadge } from "../ui/status-badge";

/** The latest deploys, build deploys, and deletions, newest first. */
export function RecentJobs({ jobs }: { jobs: RecentJobDto[] }) {
  if (jobs.length === 0) {
    return <EmptyState title="No jobs yet">Deploys and deletions show up here.</EmptyState>;
  }
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Job</th>
            <th>Project / app</th>
            <th>Status</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job.id}>
              <td>{jobKindLabel(job.kind)}</td>
              <td>
                <Target job={job} />
              </td>
              <td>
                <span className="row" style={{ gap: 8 }}>
                  <StatusBadge {...jobStatusView(job.status, job.lastErrorCode)} />
                  {job.lastErrorCode && (
                    <span className="mono small muted">{job.lastErrorCode}</span>
                  )}
                </span>
              </td>
              <td className="muted">
                <RelativeTime iso={job.updatedAt} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Target({ job }: { job: RecentJobDto }) {
  const project = job.projectName ?? "Deleted project";
  if (job.kind === "DELETE_PROJECT") return <span>{project}</span>;
  const app = job.applicationName ?? "deleted app";
  return job.applicationId ? (
    <Link href={`/apps/${job.applicationId}`}>
      {project} / {app}
    </Link>
  ) : (
    <span className="muted">
      {project} / {app}
    </span>
  );
}
