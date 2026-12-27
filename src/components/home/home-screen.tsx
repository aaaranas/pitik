"use client";

import { LayoutGrid, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { NewRollSheet } from "@/components/roll/new-roll-sheet";
import { RollCard } from "@/components/roll/roll-card";
import { PitikMark } from "@/components/shell/wordmark";
import { Page, Section } from "@/components/ui/page";
import { useSession } from "@/components/providers/session-provider";
import { useMinute } from "@/hooks/use-now";
import { useObjectUrl } from "@/hooks/use-object-url";
import { useRecentCaptures, useRollCounts, useRollCovers, useRolls } from "@/hooks/use-store";
import { isDeveloping, type Capture, type Roll } from "@/lib/db/types";
import { cn, formatCount, relativeDay } from "@/lib/utils";

/**
 * Home.
 *
 * Your latest photograph, as large as the screen allows, because that is what
 * an evening looks like. The camera is the blue shutter in the navigation, one
 * tap away here as everywhere; before there is a photograph to show, this whole
 * panel is the way in instead.
 *
 * There are no statistics here and there never should be — nobody opens a
 * camera to review their usage.
 */

/** Enough to jump back into something recent; the rest is a tap away. */
const ROLLS_ON_HOME = 6;

const HERO =
  "group relative block h-[clamp(11rem,52svh,26rem)] w-full overflow-hidden rounded-[1.875rem] outline-offset-4 lg:h-[clamp(18rem,calc(100svh-9rem),44rem)]";

export function HomeScreen() {
  const [newRollOpen, setNewRollOpen] = useState(false);
  const { data: rolls, loading: rollsLoading } = useRolls();
  const counts = useRollCounts(rolls);
  const covers = useRollCovers(rolls);
  const { data: captures, loading: capturesLoading } = useRecentCaptures(16);
  const { activeRollId } = useSession();
  const now = useMinute();

  const activeRoll = rolls.find((roll) => roll.id === activeRollId);
  const shelf = [
    ...(activeRoll ? [activeRoll] : []),
    ...rolls.filter((roll) => roll.id !== activeRollId),
  ].slice(0, ROLLS_ON_HOME);

  // A disposable is a promise not to look. Its photographs stay off this page.
  const hidden = new Set(rolls.filter((roll) => isDeveloping(roll, now)).map((roll) => roll.id));
  const [latest, ...earlier] = captures.filter((capture) => !hidden.has(capture.rollId));
  const latestRoll = latest ? rolls.find((roll) => roll.id === latest.rollId) : undefined;

  return (
    <Page className="px-3 sm:px-6">
      <header className="flex h-11 items-center px-2 sm:px-0">
        <h1 className="text-[1.875rem] font-extrabold lowercase leading-none tracking-[-0.055em] text-brand">
          Pitik
        </h1>
      </header>

      <div className="mt-2 grid gap-x-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div>
          {rollsLoading || capturesLoading ? (
            <div className={cn(HERO, "bg-paper-200")} aria-hidden />
          ) : latest ? (
            <LatestPhoto
              capture={latest}
              roll={latestRoll}
              count={latestRoll ? (counts[latestRoll.id] ?? 0) : 0}
            />
          ) : (
            <OpenCamera roll={activeRoll} first={rolls.length === 0} />
          )}
        </div>

        <div className="min-w-0">
          <div className="mt-3 grid grid-cols-2 gap-3 lg:mt-0">
            <button
              type="button"
              onClick={() => setNewRollOpen(true)}
              className="squish card p-4 text-left text-base font-semibold tracking-[-0.015em] text-ink-900 hover:bg-paper-300"
            >
              <Plus className="mb-4 size-6 text-brand" aria-hidden strokeWidth={2.4} />
              Start a roll
            </button>
            <Link
              href="/booth"
              className="squish card p-4 text-base font-semibold tracking-[-0.015em] text-ink-900 hover:bg-paper-300"
            >
              <LayoutGrid className="mb-4 size-6 text-brand" aria-hidden strokeWidth={2.2} />
              Photo booth
            </Link>
          </div>

          {earlier.length ? (
            <Section
              label="Latest photos"
              className="mt-7"
              action={<SeeAll href="/rolls?tab=camera" label="All photos" />}
            >
              <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 py-1 sm:mx-0 sm:px-0.5">
                {earlier.map((capture) => (
                  <Thumb
                    key={capture.id}
                    capture={capture}
                    inRoll={rolls.some((roll) => roll.id === capture.rollId)}
                  />
                ))}
              </div>
            </Section>
          ) : null}

          {shelf.length ? (
            <Section
              label="Your rolls"
              className="mt-7"
              action={<SeeAll href="/rolls?tab=rolls" label="All rolls" />}
            >
              <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">
                {shelf.map((roll) => (
                  <RollCard
                    key={roll.id}
                    roll={roll}
                    count={counts[roll.id] ?? 0}
                    cover={covers[roll.id]}
                    active={roll.id === activeRollId}
                  />
                ))}
              </div>
            </Section>
          ) : null}
        </div>
      </div>

      <footer className="mt-8 px-1 text-sm text-ink-600">
        Built by{" "}
        <a
          href="https://andre-milan-aranas.vercel.app"
          className="inline-flex min-h-11 items-center font-semibold text-ink-900 underline underline-offset-4"
        >
          Andre Milan Arañas
        </a>
      </footer>

      <NewRollSheet open={newRollOpen} onOpenChange={setNewRollOpen} />
    </Page>
  );
}

/** Where a photograph is kept: its roll, or the camera shelf. */
function placeOf(capture: Capture, inRoll: boolean): string {
  return inRoll ? `/rolls/${capture.rollId}` : "/rolls?tab=camera";
}

function LatestPhoto({
  capture,
  roll,
  count,
}: {
  capture: Capture;
  roll: Roll | undefined;
  count: number;
}) {
  // The full frame, not the thumbnail: this is one picture at poster size.
  const url = useObjectUrl(capture.blob);
  const day = relativeDay(capture.createdAt);
  return (
    <Link href={placeOf(capture, Boolean(roll))} className={cn(HERO, "squish bg-paper-200")}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" decoding="async" className="animate-fade size-full object-cover" />
      ) : null}
      {/* Dense enough at the foot that white type holds on a white photograph. */}
      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 via-black/55 to-transparent px-5 pb-5 pt-20 text-paper-50">
        <span className="block truncate text-[1.625rem] font-bold leading-tight tracking-[-0.035em]">
          {roll ? `${roll.emoji ? `${roll.emoji} ` : ""}${roll.title}` : "Latest photo"}
        </span>
        <span className="mt-0.5 block text-[0.9375rem]">
          {roll ? `${formatCount(count, "photo")} · ${day}` : day}
        </span>
      </span>
    </Link>
  );
}

/**
 * Before there is a photograph to show. The first thing most people ever see
 * here, so it is the way into the camera rather than an apology for being empty.
 */
function OpenCamera({ roll, first }: { roll: Roll | undefined; first: boolean }) {
  return (
    <Link
      href={roll ? `/camera?roll=${roll.id}` : "/camera"}
      className={cn(HERO, "squish bg-brand text-paper-50 hover:bg-brand-press")}
    >
      <PitikMark className="absolute right-1 top-1 h-[52%] w-auto transition-transform duration-500 ease-out group-hover:scale-[1.04]" />
      <span className="absolute inset-x-0 bottom-0 px-6 pb-6">
        <span className="block max-w-[11ch] text-balance text-[2.5rem] font-bold leading-[0.98] tracking-[-0.045em] lg:text-6xl">
          {first ? "Take your first photo" : "Take a photo"}
        </span>
        <span className="mt-3 line-clamp-2 max-w-[34ch] text-[0.9375rem] leading-snug">
          {roll
            ? `It goes into ${roll.title}.`
            : "No account needed. Photos stay on this device until you share one."}
        </span>
      </span>
    </Link>
  );
}

function SeeAll({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-my-2 inline-flex min-h-10 items-center text-sm font-semibold text-brand hover:text-brand-press"
    >
      {label}
    </Link>
  );
}

function Thumb({ capture, inRoll }: { capture: Capture; inRoll: boolean }) {
  const url = useObjectUrl(capture.thumb);
  return (
    <Link
      href={placeOf(capture, inRoll)}
      className="squish block size-[5.5rem] shrink-0 overflow-hidden rounded-[1.125rem] bg-paper-200 sm:size-28"
      aria-label={`Photo from ${relativeDay(capture.createdAt)}`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
      ) : null}
    </Link>
  );
}
