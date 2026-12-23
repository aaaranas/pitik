"use client";

import { useEffect } from "react";

/**
 * The boundary behind the boundary: only reached when the root layout itself
 * throws, so it replaces the whole document and gets none of our stylesheet or
 * fonts. Everything it needs is therefore written inline, in the palette's own
 * cream-50, cocoa-900 and cocoa-600.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[pitik]", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: "1.5rem",
          textAlign: "center",
          background: "#FDFBF7",
          color: "#2F2823",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
        }}
      >
        <title>Something jammed · Pitik</title>
        <div style={{ maxWidth: "22rem" }}>
          <h1 style={{ margin: 0, fontSize: "1.875rem", letterSpacing: "-0.03em" }}>
            Something jammed
          </h1>
          <p style={{ lineHeight: 1.6, color: "#756658" }}>
            Pitik couldn&rsquo;t open. Your photos are safe on this device — nothing here
            can delete them.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              height: "3.5rem",
              width: "100%",
              border: 0,
              background: "#2F2823",
              color: "#FDFBF7",
              font: "600 1rem ui-sans-serif, system-ui, sans-serif",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
