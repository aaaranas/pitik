import { getCameraBody, isDarkBody } from "@/lib/camera/bodies";
import { cn } from "@/lib/utils";

/**
 * The shell of one camera: its material, its colour and its machined edge.
 *
 * Shared by the working camera and the screen shown while it opens, so the
 * object is already in your hand before the picture arrives.
 */
export function CameraBodySurface({
  modelId,
  className,
  children,
}: {
  modelId: string;
  className?: string;
  children: React.ReactNode;
}) {
  const body = getCameraBody(modelId);
  return (
    <div
      data-tone={isDarkBody(body) ? "dark" : "light"}
      className={cn(
        "body-shell relative h-full",
        body.finish === "metal" ? "body-metal" : "body-plastic",
        className,
      )}
      style={
        {
          "--body-lit": body.body[0],
          "--body-mid": body.body[1],
          "--body-low": body.body[2],
          "--ink": body.ink,
          "--lamp": body.lamp,
          paddingLeft: "env(safe-area-inset-left, 0px)",
          paddingRight: "env(safe-area-inset-right, 0px)",
        } as React.CSSProperties
      }
    >
      <span aria-hidden className="body-edge pointer-events-none absolute inset-0" />
      {children}
    </div>
  );
}
