import type { Metadata, Viewport } from "next";
import {
  Archivo,
  Caveat,
  Cormorant_Garamond,
  Dancing_Script,
  DM_Mono,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { AppFrame } from "@/components/shell/app-frame";
import { SessionProvider } from "@/components/providers/session-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { ServiceWorkerBridge } from "@/components/pwa/service-worker-bridge";
import "./globals.css";

/**
 * Interface faces.
 *
 *  - **Archivo 800** for our words — headings and the wordmark (hand-set in
 *    `home-screen.tsx`'s masthead). Set tight; at display sizes the tracking is what
 *    makes it read as a masthead rather than as a big paragraph.
 *  - **Plus Jakarta Sans** for body copy and everything the user typed.
 *  - **DM Mono** for machine text: counters, timestamps, the tracked-caps
 *    micro-labels this design runs on, and the solid ink label, `.blk`.
 *
 * Caption faces below are for the booth strip only. `strip-editor.tsx`
 * deliberately renders each face picker's label in its own face, which is
 * exactly why the browser fetches them at all — a caption-only face downloads
 * lazily and needs a real consumer to trigger that.
 */
const display = Archivo({
  weight: ["600", "800"],
  subsets: ["latin"],
  variable: "--font-display-face",
  display: "swap",
});

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans-face",
  display: "swap",
});

const mono = DM_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-mono-face",
  display: "swap",
});

const captionSerif = Cormorant_Garamond({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-serif-face",
  display: "swap",
});

const captionHand = Caveat({
  weight: ["500", "700"],
  subsets: ["latin"],
  variable: "--font-hand-face",
  display: "swap",
});

const captionScript = Dancing_Script({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-script-face",
  display: "swap",
});

/** Where this copy lives, so link previews resolve to absolute image URLs. */
function siteUrl(): URL | undefined {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = process.env.NEXT_PUBLIC_SITE_URL || (host ? `https://${host}` : "");
  return url ? new URL(url) : undefined;
}

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: "Pitik — Made for moments together",
    template: "%s · Pitik",
  },
  description:
    "A nostalgic digital camera and photobooth for the people you're with. Shoot a roll, print a strip, keep the night.",
  applicationName: "Pitik",
  // `scripts/generate-icons.mjs` writes these two alongside the manifest's
  // 192/512 pair, and without this block nothing pointed at them: the
  // manifest never references a favicon, and iOS looks for the apple-touch
  // icon at the document root rather than under /icons.
  icons: {
    icon: [{ url: "/icons/favicon-32.png", type: "image/png", sizes: "32x32" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "Pitik",
    // A light app cannot use black-translucent: it forces white status-bar
    // text, which is invisible on a pastel camera body. The cost is that
    // installed content no longer runs under the status bar.
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false, date: false, address: false, email: false },
  openGraph: {
    title: "Pitik",
    description: "Made for moments together.",
    type: "website",
    siteName: "Pitik",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "The Pitik lens mark" }],
  },
  twitter: { card: "summary" },
};

export const viewport: Viewport = {
  themeColor: "#FDFBF7",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  // Zoom is left alone here so text can be enlarged. The two shooting screens
  // turn it off for themselves, where it only happens by accident.
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${mono.variable} ${captionSerif.variable} ${captionHand.variable} ${captionScript.variable}`}
    >
      <body className="antialiased">
        <ToastProvider>
          <SessionProvider>
            <AppFrame>{children}</AppFrame>
          </SessionProvider>
        </ToastProvider>
        <ServiceWorkerBridge />
      </body>
    </html>
  );
}
