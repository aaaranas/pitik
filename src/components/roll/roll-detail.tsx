"use client";

import { ArrowRight, Camera, ChevronLeft, LayoutGrid, Lock, Pencil, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CaptureViewer } from "./capture-viewer";
import { ContactSheet } from "./contact-sheet";
import { PosterSheet } from "./poster-sheet";
import { SaveRollButton } from "./save-roll-button";
import { StripGrid } from "./strip-grid";
import { ShareSheet } from "./share-sheet";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { ButtonLink, EmptyState, StatusPage } from "@/components/ui/page";
import { type TabItem, Tabs } from "@/components/ui/tabs";
import { HUES } from "@/components/ui/tiles";
import { Modal, SheetRoot } from "@/components/ui/sheet";
import { useToast } from "@/components/providers/toast-provider";
import { useMinute } from "@/hooks/use-now";
import { useCaptures, useRoll, useStrips } from "@/hooks/use-store";
import { deleteRoll, updateRoll } from "@/lib/db/repo";
import { isDeveloping } from "@/lib/db/types";
import { cn, formatCount, formatTimeUntil, relativeDay } from "@/lib/utils";

const CONTENT_TABS: readonly TabItem<"photos" | "strips">[] = [
  { id: "photos", label: "Photos" },
  { id: "strips", label: "Strips" },
];

/**
 * One roll, in full.
 *
 * The gallery is the point of the screen, so it starts at the top of the fold
 * and the metadata is a single line above it. Actions that alter the roll live
 * behind explicit taps — nothing destructive is one mis-swipe away.
 */
export function RollDetail({ rollId }: { rollId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const { data: roll, loading } = useRoll(rollId);
  const { data: captures } = useCaptures(rollId);
  const { data: strips } = useStrips(rollId);
  const now = useMinute();

  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [tab, setTab] = useState<"photos" | "strips">("photos");
  const [shareOpen, setShareOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

  if (loading) {
    return <div className="min-h-full" aria-busy />;
  }

  if (!roll) {
    return (
      <StatusPage
        title="This roll is gone"
        body="It may have been deleted, or it lives on another device."
      >
        <ButtonLink href="/rolls?tab=rolls" variant="soft" size="lg">
          Back to your rolls
        </ButtonLink>
      </StatusPage>
    );
  }

  const locked = isDeveloping(roll, now);
  const develop = async () => {
    await updateRoll(roll.id, { developedAt: Date.now() });
    toast("Developed. Here's everything.", { tone: "success" });
  };

  const saveTitle = async () => {
    const next = draftTitle.trim();
    if (next) await updateRoll(roll.id, { title: next });
    setRenaming(false);
  };

  return (
    <div className="mx-auto min-h-full w-full max-w-6xl pb-12">
      <header
        className="sticky top-0 z-20 flex items-center gap-1 bg-paper-50 px-2 pb-2 sm:px-4 lg:px-8"
        style={{ paddingTop: "calc(var(--safe-top) + 0.5rem)" }}
      >
        <Link
          href="/rolls?tab=rolls"
          className={buttonVariants({ variant: "ghost", size: "icon" })}
          aria-label="Back to rolls"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1" />
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className={buttonVariants({ variant: "ghost", size: "icon" })}
          aria-label="Share this roll"
        >
          <Share2 className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className={buttonVariants({ variant: "ghost", size: "icon" })}
          aria-label="Delete this roll"
        >
          <Trash2 className="size-5" />
        </button>
      </header>

      <div className="px-4 sm:px-6 lg:px-10">
        {renaming ? (
          <input
            autoFocus
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            onBlur={saveTitle}
            onKeyDown={(event) => {
              if (event.key === "Enter") void saveTitle();
              if (event.key === "Escape") setRenaming(false);
            }}
            aria-label="Roll name"
            className="w-full border-b-2 border-brand bg-transparent pb-1 text-3xl font-bold tracking-[-0.035em] text-ink-900 focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftTitle(roll.title);
              setRenaming(true);
            }}
            className="group max-w-full break-words text-left text-[2.5rem] font-extrabold leading-[0.95] tracking-[-0.055em] text-ink-900 sm:text-6xl"
            aria-label={`Rename ${roll.title}`}
          >
            {roll.emoji ? <span className="mr-2">{roll.emoji}</span> : null}
            {roll.title}
            {/* Without it, nothing says the title can be tapped. */}
            <Pencil
              className="ml-2.5 inline size-4 align-baseline text-ink-600 group-hover:text-ink-900"
              aria-hidden
            />
          </button>
        )}

        <p className="meta mt-2.5">
          {formatCount(captures.length, "photo")}
          {strips.length ? ` · ${formatCount(strips.length, "strip")}` : ""} ·{" "}
          {relativeDay(roll.createdAt)}
          {roll.mode === "disposable" && roll.shotLimit
            ? ` · ${Math.max(0, roll.shotLimit - captures.length)} left`
            : ""}
        </p>

        <div className="mt-4 flex max-w-md gap-3">
          <Link
            href={`/camera?roll=${roll.id}`}
            className={cn(buttonVariants({ variant: "shutter", size: "lg" }), "flex-1 px-4")}
          >
            <Camera className="size-4" aria-hidden />
            Keep shooting
          </Link>
          <Link href="/booth" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "px-5")}>
            <LayoutGrid className="size-4" aria-hidden />
            Booth
          </Link>
        </div>
      </div>

      {locked ? (
        <DevelopingState
          now={now}
          revealAt={roll.revealAt!}
          shotsTaken={captures.length}
          shotLimit={roll.shotLimit}
          onDevelop={() => void develop()}
        />
      ) : (
        <div className="px-4 sm:px-6 lg:px-10">
          {captures.length || strips.length ? (
            <div className="mt-5 grid sm:grid-cols-2">
              {captures.length ? (
                <button
                  type="button"
                  onClick={() => setPosterOpen(true)}
                  className={cn(
                    "flex min-h-14 w-full items-center justify-between px-4 text-left text-lg font-bold tracking-[-0.03em] transition-[filter] hover:brightness-95 active:brightness-90",
                    HUES.pink,
                  )}
                >
                  Make a poster of this roll
                  <ArrowRight className="size-6" aria-hidden />
                </button>
              ) : null}
              <SaveRollButton roll={roll} captures={captures} strips={strips} />
            </div>
          ) : null}
          {strips.length ? (
            <Tabs
              items={CONTENT_TABS}
              value={tab}
              onChange={setTab}
              label="Roll contents"
              idBase="roll"
              className="mt-6"
            />
          ) : null}

          <div
            className={cn((strips.length || !captures.length) && "mt-5")}
            {...(strips.length
              ? { role: "tabpanel", id: "roll-panel", "aria-labelledby": `roll-tab-${tab}` }
              : {})}
          >
            {/* Falls back to photos if the last strip goes while its tab is open. */}
            {tab === "strips" && strips.length ? (
              <StripGrid strips={strips} title={roll.title} />
            ) : captures.length ? (
              <ContactSheet captures={captures} onOpen={setViewerIndex} />
            ) : (
              <EmptyState
                title="This roll is still blank"
                body="Open the camera and take the first one. Nobody ever regrets the first photo."
              />
            )}
          </div>
        </div>
      )}

      <CaptureViewer
        captures={captures}
        index={viewerIndex}
        rollTitle={roll.title}
        onClose={() => setViewerIndex(null)}
        onIndexChange={setViewerIndex}
      />

      {locked ? null : (
        <PosterSheet
          roll={roll}
          captures={captures}
          open={posterOpen}
          onOpenChange={setPosterOpen}
        />
      )}

      <ShareSheet roll={roll} open={shareOpen} onOpenChange={setShareOpen} />

      <SheetRoot open={confirmDelete} onOpenChange={setConfirmDelete}>
        <Modal
          title={`Delete "${roll.title}"?`}
          description={`This removes ${formatCount(captures.length, "photo")} from this device. It can't be undone.`}
          footer={
            <>
              <Button variant="outline" className="flex-1" onClick={() => setConfirmDelete(false)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                onClick={async () => {
                  await deleteRoll(roll.id);
                  router.push("/rolls");
                }}
              >
                Delete
              </Button>
            </>
          }
        />
      </SheetRoot>
    </div>
  );
}

function DevelopingState({
  now,
  revealAt,
  shotsTaken,
  shotLimit,
  onDevelop,
}: {
  now: number;
  revealAt: number;
  shotsTaken: number;
  shotLimit: number | null;
  onDevelop: () => void;
}) {
  return (
    <section className="mt-6 px-4 sm:px-6 lg:px-10">
      <div className="bg-sun px-6 py-10 text-center text-ink-900">
        <Lock className="mx-auto size-8" aria-hidden />
        <h2 className="mt-4 text-2xl font-bold tracking-[-0.04em] text-ink-900">Still developing</h2>
        <p className="mx-auto mt-2 max-w-xs text-[0.9375rem] leading-relaxed">
          {shotsTaken > 0
            ? `${formatCount(shotsTaken, "shot")} on the roll${shotLimit ? ` of ${shotLimit}` : ""}. `
            : "Nothing on the roll yet. "}
          Everything opens {formatTimeUntil(revealAt, now)}.
        </p>
        <Button variant="outline" className="mt-5" onClick={onDevelop}>
          Develop it now
        </Button>
        <p className="mt-3 text-sm">Waiting is better, but it&rsquo;s your roll.</p>
      </div>
    </section>
  );
}
