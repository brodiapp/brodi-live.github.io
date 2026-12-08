// Voz por IA para los mensajes escritos: recibe { text } y devuelve { b64, mime } con el audio en MP3.
// Necesita el secreto OPENAI_API_KEY en Supabase (Edge Functions → Secrets). Sin él responde 503
// y la app usa la voz del propio móvil.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return json({ error: "no_key" }, 503);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await sb.auth.getUser(jwt);
    if (!user) return json({ error: "unauthorized" }, 401);
    const { text } = await req.json();
    const input = String(text ?? "").trim().slice(0, 300);
    if (!input) return json({ error: "empty" }, 400);
    const r = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini-tts",
        voice: "coral",
        input,
        instructions: "Habla en español de España, con energía y cercanía, como un amigo animando en una carrera.",
        response_format: "mp3",
      }),
    });
    if (!r.ok) return json({ error: "tts " + r.status }, 502);
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return json({ b64: btoa(bin), mime: "audio/mpeg" });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
