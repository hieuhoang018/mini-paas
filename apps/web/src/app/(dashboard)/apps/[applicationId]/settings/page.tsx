import type { Metadata } from "next";
import { DeleteApplication } from "@/components/applications/delete-application";
import { EnvVarsEditor } from "@/components/applications/env-vars-editor";
import { GithubSourceSettings } from "@/components/applications/github-source-settings";
import { SettingsForm } from "@/components/applications/settings-form";
import { CopyButton } from "@/components/ui/copy-button";
import { getApplication } from "@/lib/api/applications";
import { listBuilds } from "@/lib/api/builds";
import { getEnvVars } from "@/lib/api/env-vars";
import { orNotFound } from "@/lib/api/or-not-found";
import { isActiveDeployment } from "@/lib/format/status";
import { getMe } from "@/lib/api/platform";
import { getProject } from "@/lib/api/projects";
import { notOwnerReason } from "@/lib/format/access";

interface Props {
  params: Promise<{ applicationId: string }>;
}

export const metadata: Metadata = { title: "Settings" };

export default async function AppSettingsPage({ params }: Props) {
  const app = await orNotFound(getApplication((await params).applicationId));
  if (app.status === "DELETING") {
    return (
      <p className="muted">
        This application is being deleted. Its settings can&apos;t be changed.
      </p>
    );
  }
  const deploying = app.latestDeployment ? isActiveDeployment(app.latestDeployment.status) : false;
  const [project, me, envVars] = await Promise.all([
    getProject(app.projectId),
    getMe(),
    getEnvVars(app.id),
  ]);
  const notOwner = notOwnerReason(project, me);
  const locked = notOwner ?? (deploying ? "Wait for the current deployment to finish." : undefined);
  const latestBuild =
    app.source.type === "GITHUB"
      ? ((await listBuilds(app.id, undefined, 1)).items[0] ?? null)
      : null;

  return (
    <div className="stack" style={{ gap: 24 }}>
      <p className="notice small">
        Changes apply through a new deployment. Saving deploys the app with the new settings.
      </p>
      {/* Remount when the saved settings change so the form starts from them. */}
      <SettingsForm key={app.updatedAt} app={app} locked={locked} />

      {envVars ? (
        // Remount after a save so the editor starts from what's stored.
        <EnvVarsEditor
          key={envVars.map((v) => `${v.name}@${v.updatedAt}`).join("|")}
          app={app}
          variables={envVars}
          readOnlyReason={notOwner}
          deploying={deploying}
        />
      ) : (
        <section id="environment" className="card stack" aria-labelledby="env-heading">
          <h2 id="env-heading" className="section-title">
            Environment variables
          </h2>
          <p className="notice small">
            Environment variables are turned off on this platform. An admin turns them on by setting
            ENV_ENCRYPTION_KEYS for the API and the worker (see docs/env-vars.md).
          </p>
        </section>
      )}

      <GithubSourceSettings app={app} latestBuild={latestBuild} />

      <section className="card" aria-labelledby="networking-heading">
        <h2 id="networking-heading" className="section-title" style={{ marginBottom: 16 }}>
          Networking
        </h2>
        <dl className="facts">
          <div>
            <dt>Generated URL</dt>
            <dd className="row" style={{ flexWrap: "nowrap" }}>
              <code>{app.url}</code>
              <CopyButton text={app.url} label="Copy URL" />
            </dd>
          </div>
          <div>
            <dt>Hostname</dt>
            <dd className="mono">{app.hostname}</dd>
          </div>
        </dl>
      </section>

      <section
        id="danger"
        className="card"
        aria-labelledby="danger-heading"
        style={{ borderColor: "color-mix(in srgb, var(--failed) 35%, var(--border))" }}
      >
        <h2
          id="danger-heading"
          className="section-title"
          style={{ marginBottom: 12, color: "var(--failed)" }}
        >
          Delete application
        </h2>
        <DeleteApplication
          applicationId={app.id}
          projectId={app.projectId}
          slug={app.slug}
          blockedReason={deploying ? "Wait for the current deployment to finish." : undefined}
        />
      </section>
    </div>
  );
}
