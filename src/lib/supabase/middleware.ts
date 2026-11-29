import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

// The Stripe webhook is called by Stripe (no session): it checks its own signature.
// The legal pages must be readable before signing up. The cron job checks its own secret.
const PUBLIC_PATHS = [
  "/connexion", "/inscription", "/mot-de-passe-oublie", "/auth", "/api/stripe/webhook", "/api/cron",
  "/conditions-generales", "/confidentialite", "/mentions-legales",
];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, anonKey } = getSupabaseEnv();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Do not run code between createServerClient and getUser(): it refreshes the session.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!user && !isPublic) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/connexion";
    redirect.search = path !== "/" ? `?next=${encodeURIComponent(path)}` : "";
    return NextResponse.redirect(redirect);
  }

  if (user && (path === "/connexion" || path === "/inscription")) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/tableau-de-bord";
    redirect.search = "";
    return NextResponse.redirect(redirect);
  }

  return response;
}
