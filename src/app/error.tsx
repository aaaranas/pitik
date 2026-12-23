"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ButtonLink, StatusPage } from "@/components/ui/page";

/**
 * Last-resort error boundary.
 *
 * Says what happened in one plain sentence and offers the one useful action.
 * The stack goes to the console for whoever is debugging; it is never put in
 * front of someone who just wanted to take a photo.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[pitik]", error);
  }, [error]);

  return (
    <StatusPage
      title="Something jammed"
      body="Pitik hit a problem on this screen. Your photos are safe on this device — nothing here can delete them."
    >
      <Button variant="primary" size="lg" onClick={() => retry()}>
        Try again
      </Button>
      <ButtonLink href="/" variant="outline" size="lg">
        Go home
      </ButtonLink>
    </StatusPage>
  );
}
