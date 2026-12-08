/**
 * Lecturas derivadas del estado: tú como corredor y la lista de corredores visibles.
 */
import { SIM } from '../config.js';
import { lastP } from '../domain/runner.js';
import { runtime } from './runtime.js';
import { S, myShort } from './store.js';
import { goalFor } from './races.js';

export function meNow() {
  const m = S.me;
  if (!m) return null;
  return {
    id: 'me',
    me: true,
    name: myShort(),
    raceId: m.raceId,
    free: m.raceId === 'free',
    goal: goalFor(m.raceId),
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

export const byId = (id) => (id === 'me' ? meNow() : runtime.remote[id] || null);
