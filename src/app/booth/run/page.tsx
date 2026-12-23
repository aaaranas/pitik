import type { Metadata, Viewport } from "next";
import { BoothRoute } from "@/components/booth/booth-route";

export const metadata: Metadata = {
  title: "Booth",
};

// A viewfinder is a fixed frame: pinch-zooming the chrome only ever happens by
// accident, while reaching for the shutter.
export const viewport: Viewport = { maximumScale: 1 };

export default function Page() {
  return <BoothRoute />;
}
