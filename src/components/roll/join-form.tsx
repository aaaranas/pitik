"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { isShareCode } from "@/lib/ids";
import { cn } from "@/lib/utils";

/**
 * Typing in a code somebody read out.
 *
 * The share sheet says "read it out", which is only useful advice if there is
 * somewhere on the other phone to put it.
 */
export function JoinForm({ className }: { className?: string }) {
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);

  return (
    <form
      noValidate
      className={cn("text-left", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (isShareCode(code)) router.push(`/join/${code}`);
        else setError(true);
      }}
    >
      <label htmlFor={id} className="block text-sm font-medium text-cocoa-900">
        Got a code from someone?
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id={id}
          value={code}
          maxLength={6}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Six letters or numbers"
          aria-invalid={error}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            setCode(event.target.value.replace(/\s/g, "").toUpperCase());
            setError(false);
          }}
          className="field min-w-0 flex-1 font-mono tracking-[0.12em] placeholder:font-sans placeholder:tracking-normal"
        />
        <Button type="submit" variant="outline">
          Join
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-sm text-blush-deep" role="alert">
          Codes are six letters and numbers. Check it and try again.
        </p>
      ) : null}
    </form>
  );
}
