import { getOwner } from "@/lib/supabase/owner";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  if (!(await getOwner())) {
    return Response.json({ error: "Owner sign-in required." }, { status: 401, headers });
  }

  const db = await createClient();
  const [root, entries] = await Promise.all([
    db.from("nodes").select("id").is("parent_id", null).single(),
    db.from("entries").select("id", { head: true }).limit(0),
  ]);
  const ok = !root.error && !!root.data && !entries.error;
  return Response.json({
    isOwner: true,
    archiveRootVisible: !!root.data && !root.error,
    entriesQueryAccepted: !entries.error,
  }, { status: ok ? 200 : 403, headers });
}
