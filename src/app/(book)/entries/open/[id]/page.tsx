import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { uuid } from "@/lib/supabase/folders";

export default async function OpenEntry({ params }: PageProps<"/entries/open/[id]">) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const db = await createClient(true);
  const { data, error } = await db.rpc("read_side_notes", {}, { get: true })
    .select("slug").eq("id", id).maybeSingle();
  if (error) throw new Error("Couldn’t open this entry.");
  if (!data) notFound();
  redirect(`/entries/${data.slug}`);
}
