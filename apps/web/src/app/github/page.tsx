import type { Metadata } from "next";
import { InstallButton } from "@/components/github/install-button";
import { InstallationCard } from "@/components/github/installation-card";
import { TopBar } from "@/components/shell/top-bar";
import { getGithubStatus, listInstallations } from "@/lib/api/github";

export const metadata: Metadata = { title: "GitHub" };

const PERMISSIONS = "Actions (read), Contents (read), Metadata (read)";

export default async function GithubPage() {
  const status = await getGithubStatus();
  const installations = status.configured ? (await listInstallations()).items : [];

  return (
    <>
      <TopBar crumbs={[{ label: "GitHub" }]} />
      <main className="content" style={{ maxWidth: 860 }}>
        <div className="page-head">
          <div>
            <h1 className="page-title">GitHub</h1>
            <p className="muted">
              Your repository&apos;s GitHub Actions workflow builds and publishes a public image;
              MiniPaaS deploys it when the build passes.
            </p>
          </div>
        </div>

        {!status.configured ? (
          <section className="empty" style={{ borderStyle: "solid" }} aria-label="Not configured">
            <h2 className="section-title" style={{ color: "var(--text)" }}>
              GitHub isn&apos;t set up
            </h2>
            <p>
              The server has no GitHub App configured. Create one and add its settings to{" "}
              <code>.env</code> as described in <code>docs/github.md</code>, then restart the API.
            </p>
          </section>
        ) : installations.length === 0 ? (
          <section className="empty" style={{ borderStyle: "solid" }} aria-label="Not connected">
            <h2 className="section-title" style={{ color: "var(--text)" }}>
              Not connected
            </h2>
            <p>
              Install the MiniPaaS GitHub App to deploy from your repositories. Only the
              repositories you select are shared.
            </p>
            <InstallButton />
          </section>
        ) : (
          <div className="stack" style={{ gap: 20 }}>
            {installations.map((installation) => (
              <InstallationCard key={installation.id} installation={installation} />
            ))}
            <InstallButton label="Install on another account" variant="ghost" />
          </div>
        )}

        {status.configured && (
          <p className="muted small" style={{ marginTop: 24 }}>
            The App
            {status.appSlug ? (
              <>
                {" "}
                <code>{status.appSlug}</code>
              </>
            ) : null}{" "}
            asks for {PERMISSIONS}. It never writes to your repositories.
          </p>
        )}
      </main>
    </>
  );
}
