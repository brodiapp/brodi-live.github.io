/**
 * Seguir por código, solicitudes de amistad y ánimos.
 */
import { ui } from '../ports.js';
import { seal, ub64 } from '../lib/crypto.js';
import { runtime } from '../state/runtime.js';
import { S, myShort, save } from '../state/store.js';
import { shared } from './keys.js';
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

export async function sendCheer(id, msg) {
  const d = runtime.remote[id];
  if (!d || !d.pk || !runtime.sb) return;
  try {
    S.profDirty = true;
    await push();
    const box = await seal(await shared(d.pk), JSON.stringify({ m: msg, a: myShort() === 'Tú' ? '' : myShort() }));
    const { error } = await runtime.sb.from('cheers').insert({ from_id: runtime.myId, entry_id: d.entry, box });
    if (error) throw error;
    ui.toast('Ánimo enviado');
  } catch (e) {
    ui.toast('No se pudo enviar');
  }
}
