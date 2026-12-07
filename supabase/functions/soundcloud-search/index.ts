import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

async function getAccessToken(clientId: string, clientSecret: string) {
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) return cachedToken;
  const credentials = btoa(clientId + ":" + clientSecret);
  const response = await fetch("https://secure.soundcloud.com/oauth/token", {
    method: "POST",
    headers: {
      "Accept": "application/json; charset=utf-8",
      "Content-Type": "application/x-www-form-urlencoded",
      "Authorization": "Basic " + credentials,
    },
    body: "grant_type=client_credentials",
  });
  if (!response.ok) throw new Error("SoundCloud authentication failed");
  const payload = await response.json();
  cachedToken = payload.access_token;
  tokenExpiresAt = Date.now() + Number(payload.expires_in ?? 3600) * 1000;
  return cachedToken as string;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization) return Response.json({ error: "Authentication required" }, { status: 401, headers: corsHeaders });

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const clientId = Deno.env.get("SOUNDCLOUD_CLIENT_ID");
    const clientSecret = Deno.env.get("SOUNDCLOUD_CLIENT_SECRET");
    if (!supabaseUrl || !supabaseKey) return Response.json({ error: "Supabase is not configured" }, { status: 503, headers: corsHeaders });
    if (!clientId || !clientSecret) return Response.json({ error: "A integração SoundCloud ainda não está configurada. Adiciona SOUNDCLOUD_CLIENT_ID e SOUNDCLOUD_CLIENT_SECRET aos Secrets do Supabase." }, { status: 503, headers: corsHeaders });

    const supabase = createClient(supabaseUrl, supabaseKey, { global: { headers: { Authorization: authorization } } });
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return Response.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });

    const body = await request.json() as { q?: string };
    const query = body.q?.trim().slice(0, 100);
    if (!query) return Response.json({ tracks: [] }, { headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const token = await getAccessToken(clientId, clientSecret);
    const endpoint = new URL("https://api.soundcloud.com/tracks");
    endpoint.searchParams.set("q", query);
    endpoint.searchParams.set("access", "playable");
    endpoint.searchParams.set("limit", "20");
    endpoint.searchParams.set("linked_partitioning", "true");

    const response = await fetch(endpoint, {
      headers: { "Accept": "application/json; charset=utf-8", "Authorization": "OAuth " + token },
    });
    if (!response.ok) return Response.json({ error: "SoundCloud search is temporarily unavailable" }, { status: response.status === 429 ? 429 : 502, headers: corsHeaders });

    const payload = await response.json();
    const collection = Array.isArray(payload) ? payload : payload.collection ?? [];
    const tracks = collection.filter((track: any) => track?.permalink_url && track?.title).map((track: any) => ({
      id: String(track.id),
      title: String(track.title).slice(0, 180),
      artist: String(track.user?.username ?? "Artista SoundCloud").slice(0, 100),
      permalink_url: track.permalink_url,
      artwork_url: track.artwork_url ?? track.user?.avatar_url ?? null,
      duration: Number(track.duration ?? 0),
      access: track.access ?? "playable",
    }));
    return Response.json({ tracks }, { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch {
    return Response.json({ error: "Could not search SoundCloud right now" }, { status: 500, headers: corsHeaders });
  }
});
