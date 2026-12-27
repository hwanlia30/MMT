import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_MAX_AGE, COUNTRY_COOKIE, LANG_COOKIE, browserCountry, pickLocale } from "@/lib/i18n/config";
import { hasSupabaseEnv, supabaseKey, supabaseUrl } from "./env";

// On the first visit, take the language and country from the browser and
// remember them. Set on the request too, so this first page already uses them.
function firstVisitCookies(request: NextRequest) {
  const accept = request.headers.get("accept-language");
  const add: [string, string][] = [];
  if (!request.cookies.has(LANG_COOKIE)) add.push([LANG_COOKIE, pickLocale(accept)]);
  const country = browserCountry(accept);
  if (!request.cookies.has(COUNTRY_COOKIE) && country) add.push([COUNTRY_COOKIE, country]);
  add.forEach(([name, value]) => request.cookies.set(name, value));
  return (response: NextResponse) => {
    add.forEach(([name, value]) => response.cookies.set(name, value, { path: "/", maxAge: COOKIE_MAX_AGE, sameSite: "lax" }));
    return response;
  };
}

// Refreshes the auth session cookie on every request so Server Components
// always see a valid login.
export async function updateSession(request: NextRequest) {
  const remember = firstVisitCookies(request);
  let response = NextResponse.next({ request });
  if (!hasSupabaseEnv) return remember(response);

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // Must run before anything else touches the response.
  const { data } = await supabase.auth.getClaims();

  // Signed out, only the landing page, sign-in, sign-up and a few public pages open.
  // Everything else, including the library and musicians, needs an account.
  const path = request.nextUrl.pathname;
  if (!data?.claims && !isPublic(path)) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    const redirect = NextResponse.redirect(url);
    // Keep any refreshed auth cookies.
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return remember(redirect);
  }

  return remember(response);
}

const PUBLIC_PREFIXES = ["/login", "/signup", "/forgot-password", "/reset-password", "/auth", "/privacy"];

function isPublic(path: string) {
  return path === "/" || PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}
