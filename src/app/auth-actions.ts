"use server";

import { createClient, createLoginClient } from "@/lib/supabase/server";

export async function signInOwner(form: FormData) {
  const email = process.env.SUPABASE_OWNER_EMAIL?.trim();
  const password = form.get("password");
  const owner = process.env.SUPABASE_OWNER_UID?.trim();
  if (!owner || !email) return "Owner access is not configured.";
  if (typeof password !== "string" || !password) {
    return "Enter your password.";
  }

  const { client, saveSession } = await createLoginClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error?.status === 429) return "Too many attempts. Wait a little before trying again.";
  if (error && (!error.status || error.status >= 500)) return "Can’t reach the sign-in service. Try again.";
  if (error || !data.session || data.user?.is_anonymous || data.user?.id !== owner) {
    return "We couldn’t verify the owner. Check your password and try again.";
  }
  saveSession();
  return null;
}

export async function signOutOwner() {
  const client = await createClient();
  const { error } = await client.auth.signOut({ scope: "local" });
  return !error;
}
