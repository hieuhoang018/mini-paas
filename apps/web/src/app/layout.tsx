import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { ShellProvider } from "@/components/shell/shell-context";
import { themeScript } from "@/components/shell/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const ui = Geist({ subsets: ["latin"], variable: "--font-geist" });
const code = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: { default: "MiniPaaS", template: "%s · MiniPaaS" },
  description: "Deploy and manage container apps on your own cluster.",
};

export const viewport: Viewport = { themeColor: "#0b0b10" };

// Every page shows live platform state; never prerender or cache it.
export const dynamic = "force-dynamic";

/** Document, fonts, and theme. The signed-in shell lives in (dashboard)/layout.tsx. */
export default function RootLayout({ children }: { children: ReactNode }) {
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
          <ToastProvider>{children}</ToastProvider>
        </ShellProvider>
      </body>
    </html>
  );
}
