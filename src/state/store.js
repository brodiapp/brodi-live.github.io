/**
 * Estado persistente del usuario (`S`) y su guardado en localStorage. Incluye la migración desde v1.
 */
import { LSK, NS } from '../config.js';
import { LS } from '../lib/storage.js';
import { genCode, newKey } from '../lib/crypto.js';

const st = LS.get(LSK) || {};

const old = NS ? {} : LS.get('brodi.v1') || {};

const pick = (k, d) => (st[k] !== undefined ? st[k] : old[k] !== undefined ? old[k] : d);

export const S = {
  tab: 'hoy',
  /* v3: ya no hay carrera por defecto. A quien venía con Valencia puesta por defecto se le quita una vez. */
  raceId: st.v3 ? st.raceId || null : st.raceId && st.raceId !== 'vlc' ? st.raceId : null,
  goals: st.goals || (old.goal ? { vlc: old.goal } : {}),
  strat: pick('strat', 'even'),
  strava: pick('strava', null),
  nick: pick('nick', ''),
  pb: st.pb || [],
  routes: st.routes || [],
  me: st.me && st.me.v === 4 ? st.me : null,
  last: st.last || null,
  vis: pick('vis', 'friends'),
  code: pick('code', null) || genCode(),
  rk: pick('rk', null) || newKey(),
  id: pick('id', null),
  friends: pick('friends', []),
  deny: pick('deny', []),
  /** Quién puede mandarte mensajes: 'all' | 'friends' | 'none'. */
  msgs: pick('msgs', 'all'),
  /** Usuarios bloqueados: no te pueden escribir ni ser tus amigos. */
  blocked: pick('blocked', []),
  blockedNames: pick('blockedNames', {}),
  /** Avisos push en este dispositivo y corredores de los que quiero avisos. */
  push: pick('push', false),
  watch: pick('watch', []),
  follows: pick('follows', []),
  sent: pick('sent', {}),
  hideAfter: pick('hideAfter', true),
  live: pick('live', true),
  alerts: st.alerts || {},
  cheerSeen: st.cheerSeen || Date.now(),
  entries: st.entries || {},
  sentSeq: st.sentSeq || 0,
  stravaState: pick('stravaState', null),
  catalog: st.catalog || [],
  inbox: st.inbox || [],
  recent: st.recent || [],
  profDirty: true,
  rekey: false,
  q: '',
  kind: 'all',
  region: 'all',
  vivo: null,
  vseg: 0,
  vscope: 'friends',
  focus: null,
  trk: { rid: null, raceId: null, mode: 0, follow: true },
};

export const save = () =>
  LS.set(LSK, {
    v3: 1,
    raceId: S.raceId,
    goals: S.goals,
    strat: S.strat,
    strava: S.strava,
    nick: S.nick,
    pb: S.pb,
    routes: S.routes,
    me: S.me,
    last: S.last,
    vis: S.vis,
    code: S.code,
    rk: S.rk,
    id: S.id,
    friends: S.friends,
    deny: S.deny,
    msgs: S.msgs,
    blocked: S.blocked,
    blockedNames: S.blockedNames,
    push: S.push,
    watch: S.watch,
    follows: S.follows,
    sent: S.sent,
    hideAfter: S.hideAfter,
    live: S.live,
    alerts: S.alerts,
    cheerSeen: S.cheerSeen,
    entries: S.entries,
    sentSeq: S.sentSeq,
    stravaState: S.stravaState,
    catalog: S.catalog,
    inbox: S.inbox,
    recent: S.recent,
  });

export const myName = () => (S.strava ? `${S.strava.first_name} ${S.strava.last_name || ''}`.trim() : S.nick || 'Tú');

export const myShort = () => (S.strava ? S.strava.first_name : S.nick || 'Tú');
