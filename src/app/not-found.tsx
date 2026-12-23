import { ButtonLink, StatusPage } from "@/components/ui/page";

export default function NotFound() {
  return (
    <StatusPage title="Nothing here" body="This frame came back blank. It happens.">
      <ButtonLink href="/camera" variant="primary" size="lg">
        Open the camera
      </ButtonLink>
      <ButtonLink href="/rolls" variant="outline" size="lg">
        See your photos
      </ButtonLink>
    </StatusPage>
  );
}
