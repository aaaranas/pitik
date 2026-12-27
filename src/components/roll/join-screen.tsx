"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { JoinForm } from "./join-form";
import { ButtonLink, StatusPage } from "@/components/ui/page";
import { useSession } from "@/components/providers/session-provider";
import { useAuth } from "@/hooks/use-auth";
import { getRollByShareCode, updateSettings } from "@/lib/db/repo";
import { isShareCode } from "@/lib/ids";
import { getSupabaseClient } from "@/lib/supabase/client";
import { pullRemote } from "@/lib/sync/pull";

type State =
  | { kind: "checking" }
  | { kind: "invalid" }
  | { kind: "local"; rollId: string; title: string }
  | { kind: "needs-account" }
  | { kind: "joining" }
  | { kind: "fetching" }
  | { kind: "error" };

/**
 * Redeeming a share code.
 *
 * Three outcomes, and the screen is honest about which one you're in:
 *  - the roll is already on this device (you scanned your own code) → open it
 *  - the roll is remote and you're signed in → join it
 *  - the roll is remote and you're not → say so, rather than silently failing
 */
export function JoinScreen({ code }: { code: string }) {
  const router = useRouter();
  const auth = useAuth();
  const { setActiveRoll } = useSession();
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      if (!isShareCode(code)) {
        setState({ kind: "invalid" });
        return;
      }
      const local = await getRollByShareCode(code);
      if (cancelled) return;
      if (local) {
        setState({ kind: "local", rollId: local.id, title: local.title });
        return;
      }
      if (auth.loading) return;
      if (!auth.configured || !auth.session) {
        setState({ kind: "needs-account" });
        return;
      }
      setState({ kind: "joining" });
      const client = getSupabaseClient();
      if (!client) {
        setState({ kind: "needs-account" });
        return;
      }
      const { data, error } = await client.rpc("join_roll_by_code", { code });
      if (cancelled) return;
      if (error || !data) {
        console.error("[pitik] join failed", error);
        setState({ kind: "error" });
        return;
      }

      // Joining grants access; it does not move any photographs. Pull now so
      // the roll has something in it when the screen opens — arriving at an
      // empty roll you just joined reads as a broken invite.
      setState({ kind: "fetching" });
      try {
        // Joining a shared roll is an explicit request for other people's
        // photos to reach this device, so sync is switched on with it.
        await updateSettings({ syncEnabled: true });
        await pullRemote(client);
      } catch {
        // The roll is joined either way; the background loop will retry.
      }
      if (cancelled) return;

      setActiveRoll(data);
      router.replace(`/rolls/${data}`);
    })();

    return () => {
      cancelled = true;
    };
  }, [auth.configured, auth.loading, auth.session, code, router, setActiveRoll]);

  const eyebrow = (
    <span className="inline-block rounded-pill bg-paper-200 py-1.5 pl-5 pr-[1.1rem] font-mono text-base tracking-[0.2em] text-ink-900">{code}</span>
  );

  switch (state.kind) {
    case "checking":
    case "joining":
      return <StatusPage eyebrow={eyebrow} body="Looking for that roll…" />;
    case "fetching":
      return <StatusPage eyebrow={eyebrow} body="Getting the photos…" />;
    case "invalid":
      return (
        <StatusPage
          eyebrow={eyebrow}
          title="That code isn’t valid"
          body="Codes are six letters and numbers. Check it and try again."
        >
          <JoinForm />
        </StatusPage>
      );
    case "local":
      return (
        <StatusPage
          eyebrow={eyebrow}
          // The roll's own title is user text, so it keeps the body face like
          // every other place someone's own words are rendered.
          title={<span className="font-sans font-semibold tracking-tight">{state.title}</span>}
          body="This roll is already on your device."
        >
          <ButtonLink href={`/rolls/${state.rollId}`} variant="primary" size="lg">
            Open it
          </ButtonLink>
        </StatusPage>
      );
    case "needs-account":
      return auth.configured ? (
        <StatusPage
          eyebrow={eyebrow}
          title="You’ll need an account for this"
          body="Joining someone else’s roll means photos have to travel between devices, and that needs somewhere to sync to. Everything else in Pitik works without one."
        >
          <ButtonLink href="/settings" variant="primary" size="lg">
            Set up an account
          </ButtonLink>
        </StatusPage>
      ) : (
        // Without a backend there is no account to set up, and sending someone
        // to Settings to look for one would be a dead end.
        <StatusPage
          eyebrow={eyebrow}
          title="Shared rolls aren’t available here"
          body="This copy of Pitik keeps everything on one device. The camera and the booth work as usual."
        >
          <ButtonLink href="/camera" variant="primary" size="lg">
            Open the camera
          </ButtonLink>
        </StatusPage>
      );
    case "error":
      return (
        <StatusPage
          eyebrow={eyebrow}
          title="Couldn’t join that roll"
          body="Check the code with whoever sent it, then try again."
        >
          <JoinForm />
          <ButtonLink href="/" variant="ghost">
            Go home
          </ButtonLink>
        </StatusPage>
      );
  }
}
