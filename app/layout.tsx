import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { APPEARANCE_INIT } from "./_components/appearance";
import { RunProvider } from "./_components/run-provider";
import "./globals.css";

const ui = Geist({ variable: "--font-ui", subsets: ["latin"] });
const code = Geist_Mono({ variable: "--font-code", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SlumberOps: hand off a backlog task, get back a tested fix",
  description:
    "An autonomous software factory: eve triages, Vercel Board queues, Factory Droids patch, Vercel Sandbox verifies, Vercel ships the preview. Sleep soundly for the holidays.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f1526",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" data-glass="off" suppressHydrationWarning className={`${ui.variable} ${code.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_INIT }} />
      </head>
      <body className="min-h-full">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-panel focus:px-3 focus:py-2">
          Skip to content
        </a>
        <RunProvider>{children}</RunProvider>
      </body>
    </html>
  );
}
