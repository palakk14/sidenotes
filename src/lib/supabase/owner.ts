import { createClient } from "./server";

// Only call on the server. Never accept an ID supplied by the browser as proof.
export async function getOwner(client?: Awaited<ReturnType<typeof createClient>>) {
  const id = process.env.SUPABASE_OWNER_UID?.trim();
  if (!id) return null;
  const supabase = client ?? await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.is_anonymous || data.user.id !== id) {
    return null;
  }
  return data.user;
}
