import { supabaseConfig } from "../src/lib/supabase/config.ts";

try {
  const { url, key } = supabaseConfig();
  const check = async (path) => fetch(new URL(path, url), {
    headers: { apikey: key },
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  });

  const auth = await check("/auth/v1/settings");
  if (!auth.ok) throw new Error(`Auth returned HTTP ${auth.status}.`);

  // A missing table response confirms that the request reached PostgREST
  // even on a new project with no tables. The schema root requires a secret.
  const data = await check("/rest/v1/sidenotes_connection_probe?limit=0");
  if (!data.ok && !(data.status === 404 && (await data.json()).code === "PGRST205")) {
    throw new Error(`Data API returned HTTP ${data.status}.`);
  }
  console.log("Supabase Auth and Data API reachable with the publishable key.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
