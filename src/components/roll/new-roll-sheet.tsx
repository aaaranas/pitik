"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { COVER_SHAPE } from "@/components/roll/roll-card";
import { SHAPES } from "@/components/ui/tiles";
import { Choice } from "@/components/ui/controls";
import { Sheet, SheetRoot } from "@/components/ui/sheet";
import { useSession } from "@/components/providers/session-provider";
import { useToast } from "@/components/providers/toast-provider";
import { createRoll } from "@/lib/db/repo";
import { COVER_STYLES, type CoverStyle } from "@/lib/db/types";
import { cn } from "@/lib/utils";

/**
 * Naming a roll.
 *
 * One required field. Everything else has a working default, because the whole
 * promise of this screen is that you can go from "let's take a photo" to a live
 * viewfinder in about four seconds. Anything that makes this form longer is
 * taking time away from the moment it exists to capture.
 */

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give tonight a name.")
    .max(60, "That's a bit long for a roll name."),
  emoji: z.string().max(8).nullable(),
  coverStyle: z.enum(["envelope", "contact", "sleeve", "polaroid"]),
  disposable: z.boolean(),
  shotLimit: z.number().int().min(4).max(72),
});

/** Suggestions, not requirements — a nudge past the blank-field freeze. */
const SUGGESTIONS = ["Dinner with", "Beach day", "Random Tuesday", "Night out", "Us"];
const EMOJI = ["📷", "🌙", "🍜", "🎂", "🏖️", "🍷", "✨", "🎄", "🚗", "💐"];

const COVER_LABELS: Record<CoverStyle, string> = {
  envelope: "Square",
  contact: "Circle",
  sleeve: "Arch",
  polaroid: "Corner",
};

export function NewRollSheet({
  open,
  onOpenChange,
  /** Where to go once the roll exists. */
  destination = "camera",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  destination?: "camera" | "roll" | "booth";
}) {
  const router = useRouter();
  const { setActiveRoll } = useSession();
  const { toast } = useToast();

  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState<string | null>(null);
  const [coverStyle, setCoverStyle] = useState<CoverStyle>("envelope");
  const [disposable, setDisposable] = useState(false);
  const [shotLimit, setShotLimit] = useState(24);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const parsed = schema.safeParse({ title, emoji, coverStyle, disposable, shotLimit });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Something's not right.");
      return;
    }

    setSaving(true);
    try {
      const roll = await createRoll({
        title: parsed.data.title,
        emoji: parsed.data.emoji,
        coverStyle: parsed.data.coverStyle,
        mode: parsed.data.disposable ? "disposable" : "standard",
        shotLimit: parsed.data.disposable ? parsed.data.shotLimit : null,
        developHours: parsed.data.disposable ? 12 : undefined,
      });
      setActiveRoll(roll.id);
      onOpenChange(false);
      setTitle("");
      setEmoji(null);
      router.push(
        destination === "camera"
          ? `/camera?roll=${roll.id}`
          : destination === "booth"
            ? "/booth"
            : `/rolls/${roll.id}`,
      );
    } catch (cause) {
      toast("Couldn't start that roll.", {
        detail: cause instanceof Error ? cause.message : undefined,
        tone: "error",
      });
    } finally {
      // Always, not just on failure: the sheet stays mounted under the home
      // screen, and would otherwise come back with a dead button.
      setSaving(false);
    }
  };

  return (
    <SheetRoot open={open} onOpenChange={onOpenChange}>
      <Sheet
        title="Name this moment"
        description="You can change it later."
        footer={
          <Button variant="shutter" size="lg" className="w-full" onClick={submit} disabled={saving}>
            {saving ? "Starting…" : "Start shooting"}
          </Button>
        }
      >
        <div className="space-y-5">
          <div>
            <label htmlFor="roll-title" className="sr-only">
              Roll name
            </label>
            <input
              id="roll-title"
              value={title}
              autoFocus
              autoComplete="off"
              enterKeyHint="go"
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submit();
              }}
              placeholder="Dinner with Sam"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "roll-title-error" : undefined}
              className="w-full border-b-2 border-edge-strong bg-transparent pb-2 text-2xl font-semibold tracking-tight text-ink-900 placeholder:text-ink-600 focus:border-brand focus:outline-none"
            />
            {error ? (
              <p id="roll-title-error" className="mt-2 text-sm text-alert">
                {error}
              </p>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setTitle(suggestion)}
                  className="h-9 rounded-pill bg-paper-200 px-3.5 text-sm font-medium text-ink-900 transition hover:bg-paper-300"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          <Field label="Emoji">
            <div className="flex flex-wrap gap-1.5">
              {EMOJI.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  aria-pressed={emoji === choice}
                  onClick={() => setEmoji(emoji === choice ? null : choice)}
                  className={cn(
                    "grid size-11 place-items-center rounded-pill text-xl transition",
                    emoji === choice
                      ? "bg-brand-tint ring-2 ring-brand"
                      : "bg-paper-200 hover:bg-paper-300",
                  )}
                >
                  {choice}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Cover">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {COVER_STYLES.map((style) => (
                <Choice
                  key={style}
                  selected={coverStyle === style}
                  onClick={() => setCoverStyle(style)}
                >
                  <span aria-hidden className={cn("size-4 bg-current", SHAPES[COVER_SHAPE[style]])} />
                  {COVER_LABELS[style]}
                </Choice>
              ))}
            </div>
          </Field>

          <div className="bg-paper-200 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={disposable}
                onChange={(event) => setDisposable(event.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-[var(--color-brand)]"
              />
              <span>
                <span className="block text-[0.9375rem] font-medium text-ink-900">
                  Make it a disposable
                </span>
                <span className="mt-0.5 block text-sm leading-snug text-ink-600">
                  A fixed number of shots, hidden until tomorrow. You shoot without
                  checking, and see everything at once.
                </span>
              </span>
            </label>

            {disposable ? (
              <div className="mt-3 flex items-center gap-2 pt-1">
                <span className="mr-1 text-sm font-medium text-ink-900">Shots</span>
                {[12, 24, 36].map((count) => (
                  <Choice
                    key={count}
                    selected={shotLimit === count}
                    onClick={() => setShotLimit(count)}
                    className={cn(shotLimit !== count && "bg-paper-50")}
                  >
                    {count}
                  </Choice>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </Sheet>
    </SheetRoot>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-ink-900">{label}</legend>
      {children}
    </fieldset>
  );
}
