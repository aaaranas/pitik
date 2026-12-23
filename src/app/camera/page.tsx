import type { Metadata, Viewport } from "next";
import { CameraRoute } from "@/components/camera/camera-route";

export const metadata: Metadata = {
  title: "Camera",
};

// A viewfinder is a fixed frame: pinch-zooming the chrome only ever happens by
// accident, while reaching for the shutter.
export const viewport: Viewport = { maximumScale: 1 };

export default function Page() {
  return <CameraRoute />;
}
