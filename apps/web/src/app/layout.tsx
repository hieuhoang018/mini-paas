import type { ProjectDto, UserDto } from "@minipaas/contracts";
import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { ShellProvider } from "@/components/shell/shell-context";
import { Sidebar } from "@/components/shell/sidebar";
import { themeScript } from "@/components/shell/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { getMe } from "@/lib/api/platform";
import { listProjects } from "@/lib/api/projects";
import "./globals.css";
import styles from "./layout.module.css";

const ui = Geist({ subsets: ["latin"], variable: "--font-geist" });
const code = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: { default: "MiniPaaS", template: "%s · MiniPaaS" },
  description: "Deploy and manage container apps on your own cluster.",
};

export const viewport: Viewport = { themeColor: "#0b0b10" };

// Every page shows live platform state; never prerender or cache it.
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The shell still renders when the API is down, so pages can show their own error.
  const [me, projects] = await Promise.all([
    getMe().catch((): UserDto | null => null),
    listProjects()
      .then((r) => r.items)
      .catch((): ProjectDto[] => []),
  ]);

  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${ui.variable} ${code.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ShellProvider>
          <ToastProvider>
            <Sidebar me={me} projects={projects} />
            <div className={styles.main}>{children}</div>
          </ToastProvider>
        </ShellProvider>
      </body>
    </html>
  );
}
