"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BoothPrint } from "@/components/objects/booth-print";
import { CameraFront } from "@/components/objects/camera-front";
import { FilmCanister } from "@/components/objects/film-canister";
import { NewRollSheet } from "@/components/roll/new-roll-sheet";
import { RollCard } from "@/components/roll/roll-card";
import { Page, Section } from "@/components/ui/page";
import { useSession } from "@/components/providers/session-provider";
import { useObjectUrl } from "@/hooks/use-object-url";
import { useRecentCaptures, useRollCounts, useRollCovers, useRolls, useSettings } from "@/hooks/use-store";
import { DEFAULT_MODEL_ID } from "@/lib/camera/bodies";
import type { Capture } from "@/lib/db/types";
import { cn, relativeDay } from "@/lib/utils";

/**
 * Home.
 *
 * The camera is the headline: the actual object, standing on a paper sweep, and
 * the largest target on the page, because the first photograph must never wait
 * on a decision. Starting a roll and running the booth sit under it, each as
 * the thing you would pick up to do it. What you have already shot comes after — beside, on a wide
 * window — as taped polaroids rather than a scroller of rounded thumbnails.
 *
 * There are no statistics here and there never should be — nobody opens a
 * camera to review their usage.
 */

/** Enough to jump back into something recent; the rest is a tap away. */
const ROLLS_ON_HOME = 6;

export function HomeScreen() {
  const [newRollOpen, setNewRollOpen] = useState(false);
  const { data: rolls, loading } = useRolls();
  const counts = useRollCounts(rolls);
  const covers = useRollCovers(rolls);
  const { data: recent } = useRecentCaptures(12);
  const { activeRollId } = useSession();
  const { settings } = useSettings();

  const activeRoll = rolls.find((roll) => roll.id === activeRollId);
  const otherRolls = rolls.filter((roll) => roll.id !== activeRollId).slice(0, ROLLS_ON_HOME);
  const blank = !loading && rolls.length === 0 && recent.length === 0;

  return (
    <Page>
      <header>
        <div className="flex items-end justify-between gap-4">
          <h1 className="font-display text-[3.75rem] font-extrabold leading-[0.86] tracking-[-0.05em] text-cocoa-900 lg:text-[5.5rem]">
            Pitik
          </h1>
          <span className="blk mb-1" aria-hidden>
            Rec ●
          </span>
        </div>
        <div className="rule-ink mt-3" aria-hidden />
        <p className="counter mt-2">Made for moments together</p>
      </header>

      <div className="mt-5 grid gap-x-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <Link
            href={activeRoll ? `/camera?roll=${activeRoll.id}` : "/camera"}
            className="squish studio group relative block overflow-hidden rounded-slab border-2 border-cocoa-900 shadow-[6px_6px_0_var(--color-cocoa-900)]"
          >
            <span className="flex items-start justify-between gap-3 p-4 pb-0 lg:p-6 lg:pb-0">
              <span className="min-w-0">
                <span className="block font-display text-[2.25rem] font-extrabold leading-[0.9] tracking-[-0.045em] text-cocoa-900 lg:text-[3.25rem]">
                  Take a photo
                </span>
                {/* The roll's own title is user text, so it stays in the body face. */}
                <span className="mt-1.5 block truncate text-sm font-medium text-cocoa-800">
                  {activeRoll ? `Into ${activeRoll.title}` : "Ready when you are"}
                </span>
              </span>
              <ArrowRight
                className="mt-1 size-6 shrink-0 text-cocoa-900 transition-transform group-hover:translate-x-1 lg:size-8"
                aria-hidden
                strokeWidth={2.4}
              />
            </span>
            {/* The camera you last used, in its own colour. */}
            <CameraFront
              modelId={settings?.defaultFilterId ?? DEFAULT_MODEL_ID}
              className="mx-auto -mt-1 block w-[92%] max-w-[26rem] pb-1 transition-transform duration-300 ease-out group-hover:-translate-y-1 lg:max-w-[30rem]"
            />
          </Link>

          <div className="mt-5 grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setNewRollOpen(true)}
              className="squish slab slab-blush p-3.5 text-left hover:bg-cream-100"
            >
              <PanelBody
                object={FilmCanister}
                label="Start a roll"
                note="Keep one evening together"
              />
            </button>
            <Link href="/booth" className="squish slab slab-butter p-3.5 hover:bg-cream-100">
              <PanelBody
                object={BoothPrint}
                label="Run the booth"
                note="It counts you in"
              />
            </Link>
          </div>
        </div>

        <div className="min-w-0">
          {recent.length ? (
            <Section
              label="Latest frames"
              className="lg:mt-0"
              action={<SeeAll href="/rolls?tab=camera" label="All photos" />}
            >
              <div className="no-scrollbar -mx-4 flex items-start overflow-x-auto px-4 pb-3 pt-3 sm:mx-0 sm:px-1">
                {recent.map((capture, index) => (
                  <div
                    key={capture.id}
                    className={cn(
                      "polaroid shrink-0",
                      index > 0 && "-ml-1.5",
                      index % 3 === 1 && "rotate-[-3deg]",
                      index % 3 === 2 && "rotate-[2deg]",
                      index === 0 && "tape",
                    )}
                  >
                    <ContactFrame capture={capture} index={index} />
                  </div>
                ))}
              </div>
            </Section>
          ) : null}

          {activeRoll ? (
            <Section label="Still shooting" className={cn(!recent.length && "lg:mt-0")}>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <RollCard
                  roll={activeRoll}
                  count={counts[activeRoll.id] ?? 0}
                  cover={covers[activeRoll.id]}
                />
              </div>
            </Section>
          ) : null}

          {otherRolls.length ? (
            <Section
              label="Your rolls"
              className={cn(!recent.length && !activeRoll && "lg:mt-0")}
              action={<SeeAll href="/rolls?tab=rolls" label="All rolls" />}
            >
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-3">
                {otherRolls.map((roll) => (
                  <RollCard
                    key={roll.id}
                    roll={roll}
                    count={counts[roll.id] ?? 0}
                    cover={covers[roll.id]}
                  />
                ))}
              </div>
            </Section>
          ) : null}

          {blank ? <FirstRun /> : null}
        </div>
      </div>

      <footer className="mt-10 text-sm text-cocoa-600">
        Built by{" "}
        <a
          href="https://andre-milan-aranas.vercel.app"
          className="inline-flex min-h-11 items-center font-semibold text-cocoa-900 underline underline-offset-4"
        >
          Andre Milan Arañas
        </a>
      </footer>

      <NewRollSheet open={newRollOpen} onOpenChange={setNewRollOpen} />
    </Page>
  );
}

function PanelBody({
  object: Object,
  label,
  note,
}: {
  object: (props: { className?: string }) => React.ReactNode;
  label: string;
  note: string;
}) {
  return (
    <>
      <Object className="h-20 w-auto lg:h-24" />
      <span className="mt-3 block font-display text-lg font-extrabold leading-tight tracking-[-0.03em] text-cocoa-900">
        {label}
      </span>
      <span className="mt-1 block text-sm leading-snug text-cocoa-600">{note}</span>
    </>
  );
}

function SeeAll({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-my-2 flex items-center gap-1 py-2 text-sm font-medium text-sky-deep hover:text-cocoa-900"
    >
      {label}
      <ArrowRight className="size-3.5" aria-hidden />
    </Link>
  );
}

/**
 * One frame on the contact strip. The polaroid mount, its tilt and its tape
 * are the wrapping element's job in `HomeScreen` — this is just the photo
 * and the chin numeral under it, numbered the way a proof sheet is.
 */
function ContactFrame({ capture, index }: { capture: Capture; index: number }) {
  const url = useObjectUrl(capture.thumb);
  return (
    <Link
      href={`/rolls/${capture.rollId}`}
      className="block"
      aria-label={`Frame from ${relativeDay(capture.createdAt)}`}
    >
      <span className="print-well block size-24 overflow-hidden bg-cream-200 sm:size-28">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : null}
      </span>
      <span aria-hidden className="counter mt-1.5 block text-center">
        {String(index + 1).padStart(2, "0")}
      </span>
    </Link>
  );
}

/**
 * The first thing most people will ever see here, so it carries the promise
 * rather than apologising for having no data. No button: the three ways to
 * begin are already the only other things on the page.
 */
function FirstRun() {
  return (
    <section className="mt-8 rounded-slab border-2 border-dashed border-cocoa-900 px-5 py-7 lg:mt-0">
      <span className="chip tint-lilac">Unexposed</span>
      <p className="mt-4 text-balance font-display text-2xl font-extrabold leading-tight tracking-[-0.03em] text-cocoa-900">
        Nothing here yet — which is the best time to start
      </p>
      <p className="mt-2 max-w-prose text-[0.9375rem] leading-relaxed text-cocoa-600">
        No account, nothing to set up. Photos are kept on this device, and they stay
        there until you share one.
      </p>
    </section>
  );
}
