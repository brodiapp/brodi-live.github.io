/**
 * Puente con la app nativa de iPhone (ios/). En la web normal no hace nada.
 *
 * - GPS: la app nativa da las posiciones (también con la pantalla bloqueada) en vez de navigator.geolocation.
 * - Segundo plano: la web le pasa a la app lo necesario para seguir subiendo puntos cifrados ella sola
 *   (entrada, clave, recorrido, sesión). Al volver, la app devuelve los puntos que subió y la web los suma.
 */
import { SB_KEY, SB_URL } from '../config.js';
import { runtime } from '../state/runtime.js';
import { S, save } from '../state/store.js';
import { race } from '../state/races.js';

const H = typeof window !== 'undefined' && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.brodi;

export const isNative = () => !!H;

const post = (o) => {
  try {
    H && H.postMessage(o);
  } catch (e) {}
};

let fixCb = null;
/** El GPS lo da la app: `cb(f)` recibe { la, lo, acc, sp, al, ts }. */
export function nativeGps(on, cb) {
  fixCb = on ? cb : null;
  post({ t: 'gps', on: !!on });
}
if (H) window.__brodiFix = (f) => fixCb && fixCb(f);

/* Sesión de Supabase leída de forma síncrona (al irse a segundo plano no da tiempo a esperar promesas). */
function sessionNow() {
  try {
    const k = Object.keys(localStorage).find((x) => /^sb-.*auth-token$/.test(x)),
      o = k && JSON.parse(localStorage.getItem(k));
    return o && (o.currentSession || o);
  } catch (e) {
    return null;
  }
}

const entryKey = (m) => (m.raceId === 'free' ? 'free:' + m.run : m.raceId);

/**
 * Estado para que la app siga sola en segundo plano. Se manda tras cada subida y, con `bg`,
 * justo cuando la app se va a segundo plano (incluye los puntos aún no subidos).
 */
export function nativeState(entryId, bg = false) {
  if (!H) return;
  const m = S.me;
  entryId = entryId || (m && S.entries[entryKey(m)]);
  if (!m || m.done || m.sim || !entryId) return post({ t: 'state', run: null });
  const ses = sessionNow(),
    r = m.raceId === 'free' ? null : race(m.raceId),
    l = m.pings[m.pings.length - 1] || { t: 0, d: 0 };
  post({
    t: 'state',
    bg,
    run: {
      sb: SB_URL,
      key: SB_KEY,
      access: ses && ses.access_token,
      refresh: ses && ses.refresh_token,
      entry: entryId,
      aes: S.rk,
      r: m.run,
      start: m.start,
      paused: !!m.pausedAt,
      pre: !!m.pre,
      seq: m.pings.length,
      sent: S.sentSeq,
      last: l,
      free: m.raceId === 'free',
      len: r ? r.len : 0,
      pts: r ? r.pts : null,
      target: r ? r.target || 0 : 0,
      tail: m.pings.slice(S.sentSeq),
    },
  });
}

if (H)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') nativeState(null, true);
  });

/* La app vuelve a primer plano: suma los puntos que subió ella y retoma la sesión si la renovó. */
if (H)
  window.__brodiResume = async (o) => {
    const m = S.me;
    if (o && o.session && runtime.sb) {
      try {
        await runtime.sb.auth.setSession({ access_token: o.session.access, refresh_token: o.session.refresh });
      } catch (e) {}
    }
    if (!m || m.done || !o || !o.pings || !o.pings.length || o.run !== m.run) return;
    for (const p of o.pings) if (p.t > (m.pings[m.pings.length - 1] || { t: -1 }).t) m.pings.push(p);
    S.sentSeq = Math.max(S.sentSeq, Math.min(m.pings.length, o.sent || 0));
    save();
    window.dispatchEvent(new Event('brodi-native-resume'));
  };

let posCb = null;
/** Una posición (para empezar): la pide a la app. */
export function nativePos(ms = 9000) {
  return new Promise((res) => {
    const t = setTimeout(() => {
      posCb = null;
      res(null);
    }, ms);
    posCb = (f) => {
      clearTimeout(t);
      posCb = null;
      res(f);
    };
    post({ t: 'pos' });
  });
}
if (H) window.__brodiPos = (f) => posCb && posCb(f);
