import type { Metadata } from "next";
import { GithubSetup } from "@/components/github/github-setup";
import { TopBar } from "@/components/shell/top-bar";

export const metadata: Metadata = { title: "Connecting GitHub" };

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? null;

/** The GitHub App's setup URL: GitHub adds `installation_id` and our `state`. */
export default async function GithubSetupPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <>
      <TopBar crumbs={[{ label: "GitHub", href: "/github" }, { label: "Setup" }]} />
      <main className="content" style={{ maxWidth: 560 }}>
        <GithubSetup installationId={first(params.installation_id)} state={first(params.state)} />
      </main>
    </>
  );
}
