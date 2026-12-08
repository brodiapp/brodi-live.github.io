/**
 * Mensajes que recibe quien corre: ánimos, mensajes escritos y notas de voz.
 * Los guarda, los enseña (ui.banner) y los hace sonar (services/voice.js).
 */
import { ui } from '../ports.js';
import { S, save } from '../state/store.js';
import { runtime } from '../state/runtime.js';
import { playClip, playNow, say } from './voice.js';

if (!runtime.inbox.length && S.inbox.length) runtime.inbox = S.inbox.slice();

/**
 * @param {{k?: 'cheer'|'text'|'voice', m?: string, a?: string, au?: string, mt?: string, du?: number}} o  contenido descifrado
 * @param {{id: string, display_name?: string, avatar_url?: string}} from  perfil de quien lo manda
 * @param {string} at  fecha de envío (ISO)
 */
export function receive(o, from, at) {
  if (S.blocked.includes(from.id) || S.msgs === 'none') return;
  if (S.msgs === 'friends' && !S.friends.some((f) => f.id === from.id)) return;
  const msg = {
    id: from.id + ':' + at,
    from: from.id,
    k: o.k || 'cheer',
    m: String(o.m || '').slice(0, 280),
    a: o.a || from.display_name || 'Un amigo',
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
  const blocked = () => ui.banner({ ...msg, blocked: true });
  if (msg.k === 'voice' && msg.au) playClip(msg.au, msg.mt, 'Nota de voz de ' + msg.a, blocked, msg.id);
  else if (msg.au) playClip(msg.au, msg.mt, '', blocked, msg.id);
  else say(spoken(msg), msg.id);
}

const spoken = (x) => (x.k === 'text' ? x.a + ' dice: ' + x.m : x.a + ': ' + x.m);

/** Vuelve a reproducir un mensaje recibido. */
export function replay(id) {
  const x = runtime.inbox.find((m) => m.id === id);
  if (!x) return;
  playNow(spoken(x), x.au, x.mt, x.id);
}

/** Aviso hablado para quien sigue (por ejemplo, "llega al km 30 en 3 min"). */
export function notify(text) {
  ui.toast(text, 5000);
  say(text);
}
