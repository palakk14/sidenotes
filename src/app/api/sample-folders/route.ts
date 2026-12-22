import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/supabase/config";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const { url, key } = supabaseConfig();
    const db = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("sample_folders", {}, { get: true })
      .abortSignal(AbortSignal.timeout(8000));
    if (error || !Array.isArray(data)) throw new Error("Folder query failed");
    const folders = data.map(({ name }) => ({ name }));
    return Response.json({ folders }, { headers });
  } catch {
    return Response.json({ error: "Folders are unavailable." }, { status: 503, headers });
  }
}
