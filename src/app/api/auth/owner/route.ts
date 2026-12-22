import { getOwner } from "@/lib/supabase/owner";

export async function GET() {
  const owner = await getOwner();
  return Response.json({ isOwner: Boolean(owner) }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
