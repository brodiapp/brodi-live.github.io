/**
 * Seguir por código, solicitudes de amistad y ánimos.
 */
import { ui } from '../ports.js';
import { seal, ub64 } from '../lib/crypto.js';
import { runtime } from '../state/runtime.js';
import { S, myShort, save } from '../state/store.js';
import { shared } from './keys.js';
import { invoke } from './backend.js';
import { FM, loadMine, push, sync } from './sync.js';

export const pendingReqs = () =>
  Object.entries(runtime.reqs)
    .filter(([k, q]) => q.pk && !S.deny.includes(k))
    .map(([id, q]) => ({ id, ...q }));

export async function accept(id) {
  const q = pendingReqs().find((x) => x.id === id);
  if (!q || !runtime.sb) return;
  const { error } = await runtime.sb
    .from('follows')
    .update({ status: 'accepted', wrapped_key: await seal(await shared(q.pk), ub64(S.rk)) })
    .eq('follower_id', id)
    .eq('runner_id', runtime.myId);
  if (error) return ui.toast('No se pudo aceptar');
  await loadMine();
  save();
  ui.refresh();
  ui.toast(q.alias + ' ya te ve');
}

export async function followCode(v) {
  const m = /(?:seguir-)?([A-Z0-9]{4})-?([A-Z0-9]{4})\s*$/i.exec(String(v || '').trim());
  if (!m) return ui.toast('Código no válido');
  const c = (m[1] + m[2]).toUpperCase();
  if (c === S.code) return ui.toast('Ese es tu código');
  if (!S.follows.includes(c)) S.follows.push(c);
  save();
  if (S.tab !== 'vivo') ui.setTab('vivo');
  if (!runtime.sb || !runtime.myId) return ui.toast('Guardado · sin conexión ahora');
  ui.toast('Buscando…');
  delete FM[c];
  await sync();
  const rows = (FM[c] || {}).rows || [],
    x = rows[0];
  ui.toast(
    !x
      ? 'Guardado · aún no comparte nada'
      : runtime.remote[x.runner_id]
        ? `Siguiendo a ${runtime.remote[x.runner_id].name}`
        : runtime.locked.some((l) => l.id === x.runner_id)
          ? `${x.display_name || 'Corredor'} comparte solo con amigos: solicita acceso`
          : `Siguiendo a ${x.display_name || 'corredor'}`,
  );
}

export async function askAccess(id) {
  if (!runtime.sb || !runtime.myId) return ui.toast('Sin conexión');
  if (!S.strava && !S.nick) {
    ui.toast('Pon tu nombre para que sepa quién eres', 4500);
    ui.setTab('per');
    return;
  }
  S.sent[id] = true;
  save();
  S.profDirty = true;
  await push();
  const { error } = await runtime.sb
    .from('follows')
    .upsert(
      { follower_id: runtime.myId, runner_id: id, status: 'pending' },
      { onConflict: 'follower_id,runner_id', ignoreDuplicates: true },
    );
  ui.toast(error ? 'No se pudo enviar' : 'Solicitud enviada');
  sync();
}

/**
 * Manda algo a un corredor: { k: 'cheer'|'text'|'voice', m: texto, au/mt/du: nota de voz }.
 * Va cifrado de extremo a extremo con la clave compartida entre los dos.
 * Los mensajes escritos se convierten en voz por IA en el servidor si la función `tts` está disponible;
 * si no, el móvil del corredor los lee con su propia voz.
 */
export async function sendMessage(id, msg) {
  const d = runtime.remote[id] || runtime.archive[id];
  if (!d || !d.pk || !runtime.sb) {
    ui.toast('Sin conexión');
    return false;
  }
  try {
    S.profDirty = true;
    await push();
    const a = myShort() === 'Tú' ? '' : myShort(),
      o = { k: msg.k, m: msg.m || '', a };
    if (msg.au) Object.assign(o, { au: msg.au, mt: msg.mt, du: msg.du });
    else if (msg.k === 'text' && !runtime.ttsOff) {
      try {
        const r = await invoke('tts', { text: (a ? a + ' dice: ' : '') + o.m });
        if (r && r.b64) Object.assign(o, { au: r.b64, mt: r.mime || 'audio/mpeg' });
        else runtime.ttsOff = true;
      } catch (e) {
        runtime.ttsOff = true;
      }
    }
    const box = await seal(await shared(d.pk), JSON.stringify(o));
    const { error } = await runtime.sb.from('cheers').insert({ from_id: runtime.myId, entry_id: d.entry, box });
    if (error) throw error;
    ui.toast(msg.k === 'voice' ? 'Nota de voz enviada' : msg.k === 'text' ? 'Mensaje enviado' : 'Ánimo enviado');
    return true;
  } catch (e) {
    console.warn('mensaje', e);
    ui.toast('No se pudo enviar');
    return false;
  }
}
