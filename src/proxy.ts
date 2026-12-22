import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/supabase/config";
import { sessionOptions } from "@/lib/supabase/server";

export async function proxy(request: NextRequest) {
  const { url, key } = supabaseConfig();
  const cookie = `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
  if (!request.cookies.getAll().some(({ name }) => name === cookie || name.startsWith(cookie + "."))) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes, headers) {
        for (const { name, value } of changes) {
          if (value) request.cookies.set(name, value);
          else request.cookies.delete(name);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of changes) {
          response.cookies.set(name, value, { ...options, ...sessionOptions });
        }
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  // Refresh only. Authorization still uses getUser() and database policies.
  await client.auth.getSession();
  return response;
}

export const config = { matcher: ["/", "/entries/:path*", "/blogs", "/gallery", "/workspace"] };
