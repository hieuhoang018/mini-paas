import { apiBaseUrl, E2E, webBaseUrl } from "./e2e-env.js";
import { pollUntil } from "./poll.js";
import { type PlatformProcess, startProcess } from "./processes.js";

export interface Page {
  status: number;
  html: string;
}

export interface Dashboard {
  process: PlatformProcess;
  /** GET a dashboard page as a browser would (server-rendered HTML). */
  page(path: string): Promise<Page>;
  /** GET JSON through the dashboard's same-origin `/api` proxy, the browser's only API path. */
  proxied<T>(path: string): Promise<{ status: number; body: T }>;
  stop(): Promise<void>;
}

/** Serves the built dashboard (`next start`) against the e2e API. */
export async function startDashboard(): Promise<Dashboard> {
  const process = startProcess(
    "web",
    "apps/web/node_modules/next/dist/bin/next",
    { API_URL: apiBaseUrl(), NEXT_TELEMETRY_DISABLED: "1" },
    ["start", `${E2E.repoRoot}apps/web`, "--hostname", "127.0.0.1", "--port", String(E2E.webPort)],
  );

  const page = async (path: string): Promise<Page> => {
    const res = await fetch(`${webBaseUrl()}${path}`);
    return { status: res.status, html: await res.text() };
  };

  try {
    await Promise.race([
      pollUntil(
        () => page("/"),
        (p) => p.status === 200,
        {
          timeoutMs: 30_000,
          intervalMs: 250,
          waitingFor: "the dashboard to serve /",
        },
      ),
      process.exited,
    ]);
  } catch (err) {
    await process.stop();
    throw err;
  }

  return {
    process,
    page,
    async proxied<T>(path: string) {
      const res = await fetch(`${webBaseUrl()}/api/v1${path}`);
      return { status: res.status, body: (await res.json()) as T };
    },
    stop: () => process.stop(),
  };
}

/** Visible text of server-rendered HTML: tags and scripts removed, entities decoded, spaces collapsed. */
export function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}
