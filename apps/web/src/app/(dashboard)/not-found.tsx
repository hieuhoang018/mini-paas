import Link from "next/link";
import { TopBar } from "@/components/shell/top-bar";

export default function NotFound() {
  return (
    <>
      <TopBar crumbs={[{ label: "Projects", href: "/" }, { label: "Not found" }]} />
      <main className="content">
        <div className="empty" style={{ marginTop: 48 }}>
          <h1 className="page-title" style={{ color: "var(--text)" }}>
            Not found
          </h1>
          <p>This page doesn&apos;t exist, or it was deleted.</p>
          <Link href="/" className="button">
            Back to projects
          </Link>
        </div>
      </main>
    </>
  );
}
