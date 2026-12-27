import type { Metadata, Viewport } from "next";
import {
  Archivo,
  Caveat,
  Cormorant_Garamond,
  Dancing_Script,
  DM_Mono,
  Onest,
} from "next/font/google";
import { AppFrame } from "@/components/shell/app-frame";
import { SessionProvider } from "@/components/providers/session-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { ServiceWorkerBridge } from "@/components/pwa/service-worker-bridge";
import "./globals.css";

/**
 * Faces.
 *
 *  - **Onest** is the interface: headings, controls, body copy, the wordmark
 *    and everything the user typed. One family, told apart by weight and size.
 *  - **DM Mono** is lettering on the camera, and codes people read out.
 *  - **Archivo** is the maker's name on the camera and one of the lettering
 *    choices for a booth strip.
 *
 * The caption faces below are for the booth strip only. `strip-editor.tsx`
 * deliberately renders each face picker's label in its own face, which is
 * exactly why the browser fetches them at all — a caption-only face downloads
 * lazily and needs a real consumer to trigger that.
 */
const sans = Onest({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans-face",
  display: "swap",
});

const display = Archivo({
  weight: ["600", "800"],
  subsets: ["latin"],
  variable: "--font-display-face",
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
    "A digital camera and photobooth for the people you're with. Shoot a roll, print a strip, keep the night.",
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
    // text, which is invisible on a white page. The cost is that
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
  themeColor: "#FFFFFF",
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
