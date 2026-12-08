/**
 * Mensajes que recibe quien corre: ánimos, mensajes escritos y notas de voz.
 * Los guarda, los enseña (ui.banner) y los hace sonar (services/voice.js).
 */
import { ui } from '../ports.js';
import { S, save } from '../state/store.js';
import { runtime } from '../state/runtime.js';
import { playClip, say } from './voice.js';

if (!runtime.inbox.length && S.inbox.length) runtime.inbox = S.inbox.slice();

/**
 * @param {{k?: 'cheer'|'text'|'voice', m?: string, a?: string, au?: string, mt?: string, du?: number}} o  contenido descifrado
 * @param {{id: string, display_name?: string, avatar_url?: string}} from  perfil de quien lo manda
 * @param {string} at  fecha de envío (ISO)
 */
export function receive(o, from, at) {
  const msg = {
    id: from.id + ':' + at,
    k: o.k || 'cheer',
    m: String(o.m || '').slice(0, 280),
    a: o.a || from.display_name || 'Alguien',
    avatar: from.avatar_url || null,
    au: o.au || null,
    mt: o.mt || null,
    du: o.du || 0,
    at: Date.parse(at) || Date.now(),
  };
  if (runtime.inbox.some((x) => x.id === msg.id)) return;
  runtime.inbox.unshift(msg);
  runtime.inbox.length = Math.min(runtime.inbox.length, 50);
  S.inbox = runtime.inbox.slice(0, 30).map((x) => ({ ...x, au: null }));
  S.unread = (S.unread || 0) + 1;
  save();
  ui.banner(msg);
  if (msg.k === 'voice' && msg.au) playClip(msg.au, msg.mt, 'Nota de voz de ' + msg.a);
  else if (msg.au) playClip(msg.au, msg.mt);
  else if (msg.k === 'text') say(msg.a + ' dice: ' + msg.m);
  else say(msg.a + ': ' + msg.m);
}

/** Vuelve a reproducir un mensaje recibido. */
export function replay(id) {
  const x = runtime.inbox.find((m) => m.id === id);
  if (!x) return;
  if (x.au) playClip(x.au, x.mt);
  else say(x.k === 'text' ? x.a + ' dice: ' + x.m : x.a + ': ' + x.m);
}

/** Aviso hablado para quien sigue (por ejemplo, "llega al km 30 en 3 min"). */
export function notify(text) {
  ui.toast(text, 5000);
  say(text);
}
