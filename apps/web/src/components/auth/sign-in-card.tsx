import { GitBranch } from "lucide-react";
import { ErrorNotice } from "@/components/ui/error-notice";
import styles from "./sign-in-card.module.css";

/** The API's sign-in start route, through the dashboard's /api proxy. A full page load. */
export const GITHUB_SIGN_IN_PATH = "/api/v1/auth/github/start";

interface SignInCardProps {
  /** Why the last sign-in failed, already in user-facing words. */
  error: string | null;
  signedOut?: boolean;
}

export function SignInCard({ error, signedOut = false }: SignInCardProps) {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="sign-in-title">
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            M
          </span>
          MiniPaaS
        </div>
        <div className={styles.heading}>
          <h1 id="sign-in-title" className={styles.title}>
            Sign in
          </h1>
          <p className="muted">Deploy and manage container apps on your own cluster.</p>
        </div>
        <div className={styles.action}>
          <ErrorNotice message={error} />
          {signedOut && !error && (
            <p className="notice" role="status">
              You&apos;re signed out.
            </p>
          )}
          {/* A plain link: the browser must follow the API's redirects to GitHub and back. */}
          <a href={GITHUB_SIGN_IN_PATH} className="button" data-variant="primary">
            <GitBranch size={16} aria-hidden="true" />
            Sign in with GitHub
          </a>
          <p className="muted small">Access is by invitation.</p>
        </div>
      </section>
    </main>
  );
}
