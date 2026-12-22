import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "./config";

export async function createClient(readOnly = false) {
  const { url, key } = supabaseConfig();
  const jar = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(changes) {
        // Page renders cannot write cookies. The proxy persists session refreshes.
        if (readOnly) return;
        for (const { name, value, options } of changes) {
          jar.set(name, value, { ...options, ...sessionOptions });
        }
      },
    },
  });
}

export const sessionOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

// Do not issue a browser session until the returned user matches the owner.
export async function createLoginClient() {
  const { url, key } = supabaseConfig();
  const jar = await cookies();
  const pending = new Map<string, { value: string; options: CookieOptions }>();
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => [],
      setAll(changes) {
        for (const { name, value, options } of changes) pending.set(name, { value, options });
      },
    },
  });
  return {
    client,
    saveSession() {
      for (const [name, { value, options }] of pending) {
        jar.set(name, value, { ...options, ...sessionOptions });
      }
    },
  };
}
