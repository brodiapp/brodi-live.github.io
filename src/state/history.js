/**
 * Historial de tus actividades en este dispositivo (como el feed de Strava).
 * Se guarda aparte del estado principal para no reescribirlo en cada punto GPS.
 */
import { LSK } from '../config.js';
import { LS } from '../lib/storage.js';
import { simplify } from '../lib/geo.js';
import { lastP, movingTime } from '../domain/runner.js';

const KEY = LSK + '.hist',
  MAX = 30;

let H = LS.get(KEY) || [];

/** Actividades, la más reciente primero. */
export const history = () => H;

export const histRun = (run) => H.find((x) => String(x.run) === String(run)) || null;

/** Reduce los puntos para guardar: ruta simplificada a ~3 m (libre) o un punto cada 30 s (carrera). */
export function compact(pings, tol = 3) {
  if (pings.length < 3) return pings.slice();
  if (pings.some((p) => p.la != null)) {
    const idx = simplify(
      pings.map((p, i) => [p.la ?? 0, p.lo ?? 0, i]),
      tol,
    ).map((p) => p[2]);
    const keep = new Set(idx);
    pings.forEach((p, i) => p.b && keep.add(i) && i > 0 && keep.add(i - 1));
    const out = pings.filter((_, i) => keep.has(i));
    return out.length > 1500 ? compact(pings, tol * 2) : out;
  }
  const out = [pings[0]];
  for (const p of pings.slice(1, -1)) if (p.t - out[out.length - 1].t >= 30) out.push(p);
  out.push(pings[pings.length - 1]);
  return out;
}

function persist() {
  while (!LS.set(KEY, H) && H.length > 1) H = H.slice(0, -1);
}

/** Guarda una actividad terminada. */
export function addRun(m, extra = {}) {
  if (!m || !m.pings || m.pings.length < 2) return;
  const l = lastP(m),
    e = {
      run: m.run,
      raceId: m.raceId,
      start: m.start,
      end: m.doneAt || Date.now(),
      dnf: !!m.dnf,
      d: l.d,
      t: l.t,
      mv: movingTime(m),
      pings: compact(m.pings),
      ...extra,
    };
  H = [e, ...H.filter((x) => x.run !== m.run)].slice(0, MAX);
  persist();
}

export function removeRun(run) {
  H = H.filter((x) => String(x.run) !== String(run));
  persist();
}
