/**
 * Detección de vueltas en modo libre (pista o circuito). Función pura.
 */
import { hav } from '../lib/geo.js';

/* vueltas: cada vez que vuelves a pasar por el punto de salida (pista, circuito) */
export function laps(rn) {
  const P = rn.pings.filter((p) => p.la != null);
  if (P.length < 10) return [];
  const s = [P[0].la, P[0].lo],
    out = [];
  let from = P[0],
    inside = true,
    best = null,
    bd = 1e9;
  const commit = () => {
    if (best && best.d - from.d > 150) {
      out.push({ n: out.length + 1, t: best.t, lap: best.t - from.t, dist: best.d - from.d });
      from = best;
    }
    best = null;
    bd = 1e9;
  };
  for (const p of P) {
    const d = hav(s, [p.la, p.lo]);
    if (d < 20) {
      if (!inside && p.d - from.d > 150 && d < bd) {
        bd = d;
        best = p;
      }
    } else if (d > 35) {
      if (best) commit();
      inside = false;
    }
  }
  if (best && rn.done) commit();
  return out;
}
