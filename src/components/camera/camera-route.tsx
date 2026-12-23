"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { CameraScreen } from "./camera-screen";
import { useSession } from "@/components/providers/session-provider";
import { useCaptures, useRoll } from "@/hooks/use-store";

/**
 * Resolves which roll the camera is shooting into, then hands over.
 *
 * `?roll=` wins if present (that's how the tab bar and roll screens deep-link);
 * otherwise the active session roll is used. If there is neither, the camera
 * simply shoots into the camera library — no roll is invented, and opening the
 * camera never stops to ask a question.
 */
function CameraRouteInner() {
  const params = useSearchParams();
  const requestedId = params.get("roll");
  const router = useRouter();
  const { activeRollId, setActiveRoll, destinationFor, ready } = useSession();
  /** The `?roll=` already acted on, so stepping out of it is allowed to stick. */
  const adoptedRef = useRef<string | null>(null);

  /**
   * Where this session is filing photographs.
   *
   * Resolved up front purely so the header and the recent-frame thumbnail can
   * show the right collection. The capture path resolves it again at the moment
   * of the press, which is what actually decides where a frame lands.
   */
  const [destination, setDestination] = useState<string | null>(null);

  const rollId = requestedId ?? activeRollId ?? destination;
  const { data: roll } = useRoll(rollId ?? undefined);
  const { data: captures } = useCaptures(rollId ?? undefined);

  useEffect(() => {
    if (!ready) return;
    if (adoptedRef.current === requestedId) return;
    adoptedRef.current = requestedId;
    if (requestedId) setActiveRoll(requestedId);
  }, [ready, requestedId, setActiveRoll]);

  /**
   * Both halves matter. The URL alone would be re-adopted on the next visit,
   * and the session alone used to be undone by the effect above while `?roll=`
   * was still in the address — so the × did nothing, and every later photo kept
   * joining a roll the user believed they had left.
   */
  const leaveRoll = useCallback(() => {
    setActiveRoll(null);
    router.replace("/camera", { scroll: false });
  }, [router, setActiveRoll]);

  useEffect(() => {
    if (!ready || requestedId || activeRollId) return;
    let cancelled = false;
    void (async () => {
      const id = await destinationFor("camera");
      if (!cancelled) setDestination(id);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeRollId, destinationFor, ready, requestedId]);

  return (
    <CameraScreen
      roll={roll}
      onLeaveRoll={leaveRoll}
      captureCount={captures.length}
      lastCapture={captures.length ? captures[captures.length - 1] : null}
    />
  );
}

export function CameraRoute() {
  return (
    // `useSearchParams` needs a Suspense boundary to keep the rest of the route
    // statically renderable.
    <Suspense fallback={<div className="h-full bg-cream-50" />}>
      <CameraRouteInner />
    </Suspense>
  );
}
