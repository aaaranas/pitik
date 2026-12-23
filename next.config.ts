import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * Identifies one deploy, for the service worker's cache key.
 *
 * Written back to the environment because this file is evaluated again in every
 * build worker, and a timestamp taken twice is two different builds.
 */
const buildId = (process.env.PITIK_BUILD_ID ??=
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? Date.now().toString(36));

/** The one other origin the app may talk to, and only when it is configured. */
function supabaseSources(): string[] {
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configured) return [];
  const { origin, host } = new URL(configured);
  return [origin, `wss://${host}`];
}

/**
 * "No third-party requests", enforced by the browser rather than promised.
 *
 * `unsafe-inline` is what Next needs to bootstrap a statically rendered page; a
 * nonce would mean rendering every page per request, and these are the pages
 * that have to be cacheable for the app to open offline. What does the work
 * here is `connect-src`: even injected script would have nowhere to send a
 * photograph.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "font-src 'self'",
  `connect-src 'self' blob: data:${isDev ? " ws:" : ""} ${supabaseSources().join(" ")}`.trim(),
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Every image in the app is a local blob or a static icon, so the optimiser
  // endpoint would be attack surface with no users.
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BUILD_ID: buildId },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()",
          },
        ],
      },
      {
        // A cached worker is a release nobody receives.
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
