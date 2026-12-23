import type { Metadata } from "next";
import { ButtonLink, StatusPage } from "@/components/ui/page";

export const metadata: Metadata = {
  title: "Offline",
  robots: { index: false },
};

/**
 * Served by the service worker when a page is requested with no connection.
 *
 * Written to be reassuring rather than apologetic: the camera genuinely does
 * work from here, so the page's job is to point at it.
 */
export default function Page() {
  return (
    <StatusPage
      title="You’re offline"
      body="That page needs a connection. The camera, the booth, and everything you’ve already shot still work."
    >
      <ButtonLink href="/camera" variant="primary" size="lg">
        Open the camera
      </ButtonLink>
      <ButtonLink href="/rolls" variant="outline" size="lg">
        See your photos
      </ButtonLink>
    </StatusPage>
  );
}
