import Link from "next/link";
import styles from "./project-browser.module.css";

/** Admins only: their own projects, or every user's. */
export function ProjectScopeSwitch({ all }: { all: boolean }) {
  return (
    <nav className={styles.toggle} aria-label="Whose projects">
      <Link
        href="/"
        className="button"
        data-variant="ghost"
        aria-current={!all ? "page" : undefined}
      >
        Mine
      </Link>
      <Link
        href="/?view=all"
        className="button"
        data-variant="ghost"
        aria-current={all ? "page" : undefined}
      >
        All
      </Link>
    </nav>
  );
}
