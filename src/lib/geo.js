/**
 * Geometría de recorridos: distancias, proyección de un punto GPS sobre el trazado y simplificación.
 * Funciones puras: no tocan DOM, red ni estado.
 */
import { clamp, rad } from './math.js';

export function hav(a, b) {
  const dl = (b[0] - a[0]) * rad,
    dn = (b[1] - a[1]) * rad,
    h = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dn / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

export function prep(r) {
  const P = r.pts,
    c = [0];
  for (let i = 1; i < P.length; i++) c.push(c[i - 1] + hav(P[i - 1], P[i]));
  const raw = c[c.length - 1] || 1,
    k = r.target && Math.abs(r.target / raw - 1) < 0.04 ? r.target / raw : 1;
  r.cum = c.map((v) => v * k);
  r.len = r.cum[r.cum.length - 1];
  r.kx = Math.cos(P[0][0] * rad) * 111320;
  r.xy = P.map((p) => toXY(r, p[0], p[1]));
  let a = 90,
    b = 180,
    c2 = -90,
    d = -180;
  for (const p of P) {
    a = Math.min(a, p[0]);
    b = Math.min(b, p[1]);
    c2 = Math.max(c2, p[0]);
    d = Math.max(d, p[1]);
  }
  r.bb = [
    [a, b],
    [c2, d],
  ];
  r.loop = hav(P[0], P[P.length - 1]) < 500;
  return r;
}

const toXY = (r, la, lo) => [(lo - r.pts[0][1]) * r.kx, (la - r.pts[0][0]) * 110540];

function segAt(r, d) {
  let lo = 0,
    hi = r.cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (r.cum[m] <= d) lo = m;
    else hi = m;
  }
  return lo;
}

export function posD(r, d) {
  d = clamp(d, 0, r.len);
  const i = segAt(r, d),
    j = Math.min(i + 1, r.pts.length - 1),
    s = r.cum[j] - r.cum[i] || 1,
    f = (d - r.cum[i]) / s,
    a = r.pts[i],
    b = r.pts[j];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

export function sliceD(r, d) {
  d = clamp(d, 0, r.len);
  if (d <= 0) return [];
  const i = segAt(r, d),
    o = r.pts.slice(0, i + 1);
  o.push(posD(r, d));
  return o;
}

/* punto más cercano del recorrido dentro de la ventana [from,to] de distancia */
export function snap(r, la, lo, from = 0, to = Infinity) {
  const p = toXY(r, la, lo);
  let best = Infinity,
    bd = from;
  for (let i = 1; i < r.xy.length; i++) {
    if (r.cum[i] < from || r.cum[i - 1] > to) continue;
    const a = r.xy[i - 1],
      b = r.xy[i],
      vx = b[0] - a[0],
      vy = b[1] - a[1],
      L = vx * vx + vy * vy || 1;
    const f = clamp(((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L, 0, 1),
      qx = a[0] + vx * f - p[0],
      qy = a[1] + vy * f - p[1],
      dd = qx * qx + qy * qy;
    if (dd < best) {
      best = dd;
      bd = r.cum[i - 1] + (r.cum[i] - r.cum[i - 1]) * f;
    }
  }
  return { d: clamp(bd, from, Math.min(to, r.len)), off: Math.sqrt(best) };
}

/* Douglas-Peucker en metros */
export function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const kx = Math.cos(pts[0][0] * rad) * 111320,
    X = pts.map((p) => [(p[1] - pts[0][1]) * kx, (p[0] - pts[0][0]) * 110540]);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop();
    let mx = 0,
      mi = -1;
    const ax = X[a][0],
      ay = X[a][1],
      vx = X[b][0] - ax,
      vy = X[b][1] - ay,
      L = vx * vx + vy * vy || 1;
    for (let i = a + 1; i < b; i++) {
      const f = clamp(((X[i][0] - ax) * vx + (X[i][1] - ay) * vy) / L, 0, 1),
        dx = ax + vx * f - X[i][0],
        dy = ay + vy * f - X[i][1],
        d = dx * dx + dy * dy;
      if (d > mx) {
        mx = d;
        mi = i;
      }
    }
    if (mi > 0 && mx > tol * tol) {
      keep[mi] = 1;
      st.push([a, mi], [mi, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
