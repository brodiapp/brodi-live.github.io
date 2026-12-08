// Avisos a quien sigue a un corredor (Web Push estándar, sin servicios de terceros ni claves externas).
// Acciones (POST { action, ... } con la sesión del usuario):
//   key                         → { key } clave pública VAPID (se crea sola la primera vez)
//   sub { sub }                 → guarda la suscripción de este dispositivo
//   unsub { endpoint }          → la borra
//   watch { runner, on }        → activa/desactiva avisos de un corredor
//   notify { kind, title, body, url } → solo el propio corredor: avisa a quien le sigue con avisos
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function vapid() {
  const { data } = await sb.from("app_keys").select("value").eq("name", "vapid").maybeSingle();
  if (data) return data.value as { publicKey: string; privateKey: string };
  const k = webpush.generateVAPIDKeys();
  await sb.from("app_keys").upsert({ name: "vapid", value: k });
  return k;
}

/* separación mínima entre avisos del mismo tipo de un corredor */
const GAP: Record<string, number> = { start: 600, finish: 600, aid: 120, pause: 300 };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await sb.auth.getUser(jwt);
    if (!user) return json({ error: "unauthorized" }, 401);
    const b = await req.json();

    if (b.action === "key") return json({ key: (await vapid()).publicKey });

    if (b.action === "sub") {
      const s = b.sub;
      if (!s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth) return json({ error: "bad sub" }, 400);
      await sb.from("push_subs").upsert({ endpoint: s.endpoint, user_id: user.id, p256dh: s.keys.p256dh, auth: s.keys.auth });
      return json({ ok: true });
    }

    if (b.action === "unsub") {
      await sb.from("push_subs").delete().eq("endpoint", b.endpoint).eq("user_id", user.id);
      return json({ ok: true });
    }

    if (b.action === "watch") {
      if (b.on) await sb.from("push_watch").upsert({ user_id: user.id, runner_id: b.runner });
      else await sb.from("push_watch").delete().eq("user_id", user.id).eq("runner_id", b.runner);
      return json({ ok: true });
    }

    if (b.action === "notify") {
      const kind = String(b.kind || "").slice(0, 20),
        gap = GAP[kind] ?? 300;
      const { data: last } = await sb.from("push_log").select("at").eq("runner_id", user.id).eq("kind", kind).maybeSingle();
      if (last && Date.now() - Date.parse(last.at) < gap * 1000) return json({ skipped: "recent" });
      await sb.from("push_log").upsert({ runner_id: user.id, kind, at: new Date().toISOString() });
      const { data: w } = await sb.from("push_watch").select("user_id").eq("runner_id", user.id);
      const ids = (w ?? []).map((x) => x.user_id).filter((id) => id !== user.id);
      if (!ids.length) return json({ sent: 0 });
      const { data: subs } = await sb.from("push_subs").select("*").in("user_id", ids);
      const k = await vapid();
      webpush.setVapidDetails("https://brodiapp.github.io", k.publicKey, k.privateKey);
      const payload = JSON.stringify({
        title: String(b.title || "Brodi").slice(0, 80),
        body: String(b.body || "").slice(0, 160),
        url: String(b.url || "https://brodiapp.github.io/").slice(0, 300),
        tag: user.id + ":" + kind,
      });
      let sent = 0;
      await Promise.all(
        (subs ?? []).map(async (s) => {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 600, urgency: "high" });
            sent++;
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint);
          }
        }),
      );
      return json({ sent });
    }

    return json({ error: "unknown action" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
