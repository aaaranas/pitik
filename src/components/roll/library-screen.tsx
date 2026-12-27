"use client";

import { Camera, Heart, Images, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { CaptureViewer } from "./capture-viewer";
import { ContactSheet } from "./contact-sheet";
import { JoinForm } from "./join-form";
import { NewRollSheet } from "./new-roll-sheet";
import { RollCard } from "./roll-card";
import { StripGrid } from "./strip-grid";
import { Button } from "@/components/ui/button";
import { ButtonLink, EmptyState, Page, PageHeader, Section } from "@/components/ui/page";
import { type TabItem, Tabs } from "@/components/ui/tabs";
import { useObjectUrl } from "@/hooks/use-object-url";
import {
  useCaptures,
  useFavorites,
  useLibraryId,
  useRollCounts,
  useRollCovers,
  useRolls,
  useStrips,
} from "@/hooks/use-store";
import type { Capture } from "@/lib/db/types";
import { formatCount, relativeDay } from "@/lib/utils";

/**
 * Everything you've shot, in three places.
 *
 * Camera photos and booth strips each have a standing home, because most
 * shooting is not part of a named session and filing it under an invented
 * "Thursday night" was a lie about what the user did. Rolls stay exactly as
 * they were: moments somebody deliberately started.
 */

type Tab = "camera" | "booth" | "rolls";

const TABS: readonly TabItem<Tab>[] = [
  { id: "camera", label: "Camera", icon: Camera },
  { id: "booth", label: "Booth", icon: LayoutGrid },
  { id: "rolls", label: "Rolls", icon: Images },
];

function isTab(value: string | null): value is Tab {
  return value === "camera" || value === "booth" || value === "rolls";
}

export function LibraryScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("tab");

  // The tab lives in the URL so that saving a strip can land you on the booth
  // shelf, and so a back button behaves the way people expect.
  // Derived from the URL rather than mirrored into state: a second source of
  // truth here would fight the back button.
  const tab: Tab = isTab(requested) ? requested : "camera";

  const selectTab = useCallback(
    (next: Tab) => router.replace(`/rolls?tab=${next}`, { scroll: false }),
    [router],
  );

  const [newRollOpen, setNewRollOpen] = useState(false);

  return (
    <Page>
      <PageHeader
        title="Your photos"
        action={
          tab === "rolls" ? (
            <Button variant="primary" onClick={() => setNewRollOpen(true)}>
              New roll
            </Button>
          ) : null
        }
      />

      <Tabs
        items={TABS}
        value={tab}
        onChange={selectTab}
        label="Library"
        idBase="library"
        className="mt-5"
      />

      <div role="tabpanel" id="library-panel" aria-labelledby={`library-tab-${tab}`}>
        {tab === "camera" ? <CameraTab /> : null}
        {tab === "booth" ? <BoothTab /> : null}
        {tab === "rolls" ? <RollsTab onNewRoll={() => setNewRollOpen(true)} /> : null}
      </div>

      <NewRollSheet open={newRollOpen} onOpenChange={setNewRollOpen} destination="camera" />
    </Page>
  );
}

/** Blank frames while the shelf is read, in the shape of what is coming. */
function Loading({ className }: { className: string }) {
  return (
    <div className={className} aria-hidden>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="aspect-square animate-pulse rounded-frame bg-paper-200" />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------- camera

function CameraTab() {
  const libraryId = useLibraryId("camera");
  const { data: captures, loading } = useCaptures(libraryId ?? undefined);
  const { data: favorites } = useFavorites();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  if (loading && !captures.length) {
    return <Loading className="mt-6 grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6" />;
  }

  return (
    <>
      {/* Favourites are gathered from everywhere, rolls included, so they can
          exist while the camera shelf itself is still empty. */}
      {favorites.length ? (
        <Section label="Favourites" className="mt-6">
          <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {favorites.map((capture) => {
              const index = captures.findIndex((item) => item.id === capture.id);
              return (
                <FavoriteFrame
                  key={capture.id}
                  capture={capture}
                  onOpen={index >= 0 ? () => setViewerIndex(index) : null}
                />
              );
            })}
          </div>
        </Section>
      ) : null}

      {captures.length ? (
        <Section label={formatCount(captures.length, "photo")} className="mt-6">
          <ContactSheet captures={captures} onOpen={setViewerIndex} />
        </Section>
      ) : (
        <EmptyState
          title="No photos yet"
          body="Everything you shoot with the camera lands here, without you having to name anything first."
        >
          <ButtonLink href="/camera" variant="primary">
            Open the camera
          </ButtonLink>
        </EmptyState>
      )}

      <CaptureViewer
        captures={captures}
        index={viewerIndex}
        rollTitle="Camera"
        onClose={() => setViewerIndex(null)}
        onIndexChange={setViewerIndex}
      />
    </>
  );
}

/**
 * Opens in place when the frame is on this shelf. One that lives in a roll
 * links to the roll instead, where the frames either side of it make sense.
 */
function FavoriteFrame({ capture, onOpen }: { capture: Capture; onOpen: (() => void) | null }) {
  const url = useObjectUrl(capture.thumb);
  const className =
    "relative block size-24 shrink-0 overflow-hidden rounded-frame bg-paper-200";
  const label = `Favourite from ${relativeDay(capture.createdAt)}`;
  const content = (
    <>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
      ) : null}
      <Heart
        className="absolute bottom-1.5 right-1.5 size-4 fill-paper-50 text-paper-50 drop-shadow-[0_1px_2px_rgb(0_0_0/0.6)]"
        aria-hidden
      />
    </>
  );
  return onOpen ? (
    <button type="button" onClick={onOpen} className={className} aria-label={label}>
      {content}
    </button>
  ) : (
    <Link href={`/rolls/${capture.rollId}`} className={className} aria-label={label}>
      {content}
    </Link>
  );
}

// -------------------------------------------------------------------- booth

function BoothTab() {
  const libraryId = useLibraryId("booth");
  const { data: strips, loading } = useStrips(libraryId ?? undefined);

  if (loading && !strips.length) {
    return <Loading className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" />;
  }

  if (!strips.length) {
    return (
      <EmptyState
        title="No strips yet"
        body="Run a booth and the strip lands here, with the clip of the shoot beside it."
      >
        <ButtonLink href="/booth" variant="primary">
          Choose a booth
        </ButtonLink>
      </EmptyState>
    );
  }

  return (
    <Section label={formatCount(strips.length, "strip")} className="mt-6">
      <StripGrid strips={strips} title="Photobooth" />
    </Section>
  );
}

// -------------------------------------------------------------------- rolls

function RollsTab({ onNewRoll }: { onNewRoll: () => void }) {
  const { data: rolls, loading } = useRolls();
  const counts = useRollCounts(rolls);
  const covers = useRollCovers(rolls);

  if (loading) {
    return <Loading className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" />;
  }

  return (
    <>
      {rolls.length ? (
        <Section label={formatCount(rolls.length, "roll")} className="mt-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {rolls.map((roll) => (
              <RollCard
                key={roll.id}
                roll={roll}
                count={counts[roll.id] ?? 0}
                cover={covers[roll.id]}
              />
            ))}
          </div>
        </Section>
      ) : (
        <EmptyState
          title="No rolls yet"
          body="A roll is for one evening you want kept together. Start one and every photo you take goes into it instead of the camera shelf."
        >
          <Button variant="primary" onClick={onNewRoll}>
            Start a roll
          </Button>
        </EmptyState>
      )}
      <JoinForm className="mt-10 max-w-md" />
    </>
  );
}
