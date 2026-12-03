import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ToastProvider } from "@/components/ui/toast";
import { brand } from "@/config/brand";
import { palette, themeStyle } from "@/config/theme";
import { isSimulatorEnabled } from "@/lib/env";
import "./globals.css";

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-sans",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: { default: `${brand.name} — ${brand.tagline}`, template: `%s · ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
  openGraph: {
    type: "website",
    siteName: brand.name,
    title: `${brand.name} — ${brand.tagline}`,
    description: brand.description,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: palette.paper,
  width: "device-width",
  initialScale: 1,
};

/**
 * Shown on every page outside production. Demonstration data only ever exists
 * in non-production environments, and this makes that impossible to miss.
 */
function DevelopmentBanner() {
  if (!isSimulatorEnabled()) return null;
  return (
    <div className="border-b border-line-strong bg-sunken">
      <div className="container-page flex items-center gap-x-3 py-1 font-mono text-[11px] leading-5 text-ink-soft">
        <span className="chip chip-sim">Dev</span>
        <span className="min-w-0 truncate">
          <span className="hidden sm:inline">Development build. </span>Records marked <span className="font-medium">SIM</span> are
          demonstration data<span className="hidden sm:inline">, not real research</span>.
        </span>
        <Link href="/dev/simulator" className="link ml-auto shrink-0">
          Simulator
        </Link>
      </div>
    </div>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} style={themeStyle()}>
      <body className="flex min-h-dvh flex-col bg-paper text-ink antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-[5px] focus:bg-ink focus:px-3 focus:py-2 focus:text-sm focus:text-white"
        >
          Skip to content
        </a>
        <ToastProvider>
          <DevelopmentBanner />
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </ToastProvider>
      </body>
    </html>
  );
}
