import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { safeNextPath } from "@/lib/routes";
import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/**
 * Magic-link landing.
 *
 * Exchanges the one-time code for a session cookie, then sends the user back
 * into the app. Runs on the server so the refresh token is written as an
 * HTTP-only cookie rather than being handled in page JavaScript.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"), url.origin);

  if (!isSupabaseConfigured() || !code) {
    return NextResponse.redirect(new URL("/settings", url.origin));
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (entries) => {
        for (const { name, value, options } of entries) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    // The provider's wording stays in the log. The page shows its own sentence,
    // so a crafted link can't put words in Pitik's mouth.
    console.error("[pitik] sign-in failed", error.message);
    return NextResponse.redirect(new URL("/settings?auth_error=1", url.origin));
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
