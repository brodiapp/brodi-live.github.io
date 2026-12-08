/**
 * Lecturas derivadas del estado: tú como corredor y la lista de corredores visibles.
 */
import { histRun } from './history.js';
import { SIM } from '../config.js';
import { lastP } from '../domain/runner.js';
import { runtime } from './runtime.js';
import { S, myShort } from './store.js';

export function meNow() {
  const m = S.me;
  if (!m) return null;
  return {
    id: 'me',
    me: true,
    name: myShort(),
    raceId: m.raceId,
    free: m.raceId === 'free',
    goal: S.goals[m.raceId] || 0,
    pausedAt: m.pausedAt || null,
    avatar: S.strava && S.strava.avatar ? S.strava.avatar : null,
    strat: S.strat,
    pings: !m.done && runtime.cur && runtime.cur.t > lastP(m).t ? m.pings.concat([runtime.cur]) : m.pings,
    done: m.done,
    dnf: m.dnf,
    pre: m.pre,
    start: m.start,
    speed: m.sim ? SIM : 1,
    sim: m.sim,
    off: m.off,
    nogps: m.nogps,
    vis: S.vis,
  };
}

export function runners() {
  const o = [],
    m = meNow();
  if (m) o.push(m);
  for (const k in runtime.remote) o.push(runtime.remote[k]);
  return o;
}

/** Una actividad guardada tuya, con la forma de un corredor. */
export function histRunner(run) {
  const h = histRun(run);
  if (!h) return null;
  return {
    id: 'h:' + h.run,
    hist: true,
    name: myShort(),
    raceId: h.raceId,
    free: h.raceId === 'free',
    goal: h.goal || 0,
    strat: h.strat || 'even',
    pings: h.pings,
    done: true,
    dnf: h.dnf,
    pre: false,
    start: h.start,
    end: h.end,
    speed: 1,
    avatar: S.strava && S.strava.avatar ? S.strava.avatar : null,
    vis: S.vis,
  };
}

export const byId = (id) =>
  id === 'me'
    ? meNow()
    : String(id).startsWith('h:')
      ? histRunner(String(id).slice(2))
      : String(id).startsWith('e:')
        ? runtime.archive[id] || null
        : runtime.remote[id] || null;

/** Corredores a pintar en el mapa de una carrera, incluyendo el que se mira aunque sea una actividad pasada. */
export function scene(raceId, rid) {
  const l = runners().filter((x) => x.raceId === raceId),
    f = rid ? byId(rid) : null;
  if (f && !l.some((x) => x.id === f.id)) l.push(f);
  return l;
}

/** Id en el servidor de la actividad de un corredor (en vivo, tuya o de tu historial). */
export function eidOf(rn) {
  if (!rn) return null;
  if (rn.entry) return rn.entry;
  const key = (raceId, run) => (raceId === 'free' ? 'free:' + run : raceId);
  if (rn.me && S.me) return S.entries[key(S.me.raceId, S.me.run)] || null;
  if (rn.hist) return S.entries[key(rn.raceId, String(rn.id).slice(2))] || null;
  return null;
}

/** Ánimos de una actividad: { n, mine }. */
export const cheersOf = (rn) => runtime.cheers[eidOf(rn)] || { n: 0, mine: false };
