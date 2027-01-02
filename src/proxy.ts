import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { signedInId } from "@/lib/supabase/claims";

// Decks go from the browser straight to storage, so its address is the one outside connection allowed.
const policy = (nonce: string) => [
  "default-src 'self'", `script-src 'self' 'nonce-${nonce}'`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
  "font-src 'self'", `connect-src 'self' ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin}`, "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
].join("; ");

/** Refreshes the session and turns away signed-out visitors. Pages check again on their own. */
export async function proxy(request: NextRequest) {
  const csp = policy(btoa(crypto.randomUUID()));
  // Next.js reads the nonce from the request header and adds it to its own scripts.
  const proceed = () => {
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", csp);
    const next = NextResponse.next({ request: { headers } });
    next.headers.set("Content-Security-Policy", csp);
    return next;
  };
  let response = proceed();
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = proceed();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const id = await signedInId(db);
  const path = request.nextUrl.pathname;
  const open = path === "/login" || path === "/auth/confirm";
  if (!id && !open) {
    const away = NextResponse.redirect(new URL("/login", request.url));
    away.headers.set("Content-Security-Policy", csp);
    away.headers.set("Cache-Control", "private, no-store");
    return away;
  }
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png).*)"] };
