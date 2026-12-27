"use client";

import { useEffect } from "react";

/**
 * Carries a full-screen surface into the browser's own bars.
 *
 * The status bar takes the page's `theme-color` and, on Android, the gesture
 * bar takes the document background. Left white, both cut the camera body off
 * in a straight line at the top and bottom of the phone.
 */
export function useSystemBars(top: string, bottom: string): void {
  useEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const previous = metas.map((meta) => meta.content);
    const background = document.body.style.background;

    metas.forEach((meta) => {
      meta.content = top;
    });
    document.body.style.background = bottom;

    return () => {
      metas.forEach((meta, index) => {
        meta.content = previous[index];
      });
      document.body.style.background = background;
    };
  }, [bottom, top]);
}
