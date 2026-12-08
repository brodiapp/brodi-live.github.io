import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const token = async (body: Record<string, string>) => {
  const r = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: Deno.env.get("STRAVA_CLIENT_ID"),
      client_secret: Deno.env.get("STRAVA_CLIENT_SECRET"),
      ...body,
    }),
  });
  if (!r.ok) throw new Error("strava " + r.status);
  return r.json();
};
const iso = (s: number) => new Date(s * 1000).toISOString();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await sb.auth.getUser(jwt);
    if (!user) return json({ error: "unauthorized" }, 401);
    const { action, code, state } = await req.json();

    if (action === "connect") {
      const t = await token({ code, grant_type: "authorization_code" });
      const a = t.athlete;
      await sb.from("strava_pending").upsert({
        state,
        athlete: {
          id: a.id, firstname: a.firstname, lastname: a.lastname, city: a.city, country: a.country,
          avatar: a.profile_medium || a.profile || null,
        },
        access_token: t.access_token, refresh_token: t.refresh_token, expires_at: iso(t.expires_at),
      });
      return json({ ok: true });
    }

    if (action === "claim") {
      const { data: p } = await sb.from("strava_pending").select("*").eq("state", state).maybeSingle();
      if (!p) return json({ pending: true });
      await sb.from("strava_links").upsert({
        user_id: user.id, athlete_id: p.athlete.id,
        access_token: p.access_token, refresh_token: p.refresh_token, expires_at: p.expires_at,
      });
      await sb.from("profiles").upsert({
        id: user.id, display_name: `${p.athlete.firstname} ${p.athlete.lastname}`.trim(), strava_id: p.athlete.id,
      });
      if (p.athlete.avatar) await sb.from("profiles").update({ avatar_url: p.athlete.avatar }).eq("id", user.id);
      await sb.from("strava_pending").delete().eq("state", state);
      return json(p.athlete);
    }

    const { data: link } = await sb.from("strava_links").select("*").eq("user_id", user.id).maybeSingle();
    if (!link) return json({ error: "not_connected" }, 404);
    let access = link.access_token;
    if (new Date(link.expires_at).getTime() < Date.now() + 60_000) {
      const t = await token({ refresh_token: link.refresh_token, grant_type: "refresh_token" });
      access = t.access_token;
      await sb.from("strava_links").update({
        access_token: t.access_token, refresh_token: t.refresh_token, expires_at: iso(t.expires_at),
      }).eq("user_id", user.id);
    }

    if (action === "profile") {
      const r = await fetch("https://www.strava.com/api/v3/athlete", { headers: { Authorization: `Bearer ${access}` } });
      const a = await r.json();
      const avatar = a.profile_medium || a.profile || null;
      const real = avatar && !/avatar\/athlete\/(large|medium)\.png/.test(avatar) ? avatar : null;
      await sb.from("profiles").update({ avatar_url: real }).eq("id", user.id);
      return json({ id: a.id, firstname: a.firstname, lastname: a.lastname, city: a.city, country: a.country, avatar: real });
    }

    if (action === "runs") {
      const r = await fetch("https://www.strava.com/api/v3/athlete/activities?per_page=100", {
        headers: { Authorization: `Bearer ${access}` },
      });
      const acts = await r.json();
      return json((Array.isArray(acts) ? acts : [])
        .filter((a: any) => a.sport_type === "Run" || a.type === "Run")
        .map((a: any) => ({
          id: String(a.id), name: a.name, date: a.start_date_local, distance: a.distance,
          moving_time: a.moving_time, elapsed_time: a.elapsed_time, workout_type: a.workout_type,
          polyline: a.map?.summary_polyline ?? "",
        })));
    }
    return json({ error: "unknown_action" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
