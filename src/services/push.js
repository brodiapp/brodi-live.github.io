/**
 * Avisos (Web Push): "Ignasi ha empezado", "pasa por Es Grau", "ha terminado".
 * Quien sigue activa los avisos en su dispositivo y elige de quién; quien corre los dispara.
 * El servidor (función `push`) solo guarda suscripciones y a quién avisar; no ve posiciones.
 */
import { S, myShort, save } from '../state/store.js';
import { runtime } from '../state/runtime.js';
import { invoke } from './backend.js';

const b64u = (s) => {
  const p = '='.repeat((4 - (s.length % 4)) % 4),
    raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** ¿Este dispositivo puede recibir avisos? En iPhone solo con Brodi añadida a la pantalla de inicio. */
export function pushSupport() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent),
    standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return ios && !standalone ? 'home' : 'no';
  return 'yes';
}

let reg = null;
async function registration() {
  if (reg) return reg;
  reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  return reg;
}

/** Activar avisos en este dispositivo (llamar dentro de un toque). Devuelve true/false o 'denied'. */
export async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  const r = await registration();
  const { key } = await invoke('push', { action: 'key' });
  let sub = await r.pushManager.getSubscription();
  if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
  await invoke('push', { action: 'sub', sub: sub.toJSON() });
  S.push = true;
  save();
  /* los que ya sigues con avisos, al servidor */
  for (const id of S.watch) invoke('push', { action: 'watch', runner: id, on: true }).catch(() => {});
  return true;
}

export async function disablePush() {
  try {
    const r = await registration(),
      sub = await r.pushManager.getSubscription();
    if (sub) {
      await invoke('push', { action: 'unsub', endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe();
    }
  } catch (e) {}
  S.push = false;
  save();
}

/** Avisos de un corredor (su id en el servidor). */
export async function watch(runnerId, on) {
  S.watch = on ? [...new Set([...S.watch, runnerId])] : S.watch.filter((x) => x !== runnerId);
  save();
  try {
    await invoke('push', { action: 'watch', runner: runnerId, on });
  } catch (e) {}
}

export const watching = (runnerId) => S.watch.includes(runnerId);

/** Quien corre: avisa a quien le sigue con avisos. No bloquea ni falla nunca. */
export function notifyFollowers(kind, body) {
  if (!runtime.sb || !runtime.myId || !S.live) return;
  const url = 'https://brodiapp.github.io/#vivo';
  invoke('push', { action: 'notify', kind, title: myShort() === 'Tú' ? 'Brodi' : myShort(), body, url }).catch(() => {});
}
