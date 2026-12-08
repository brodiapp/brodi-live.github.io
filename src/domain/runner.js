/**
 * Cálculos sobre un corredor: ritmo actual y medio, parciales, proyección de meta y hora de paso por un punto.
 * Funciones puras: reciben el corredor y el recorrido, no leen estado global. Cubiertas por tests.
 */
import { clamp } from '../lib/math.js';

export const lastP = (rn) => (rn.pings.length ? rn.pings[rn.pings.length - 1] : { t: 0, d: 0 });

export const baseP = (rn) => (rn.pings.length && rn.pings[0].t < 1 ? rn.pings[0] : { t: 0, d: 0 });

/** Segundo de carrera "ahora". En pausa, el reloj se queda quieto en el momento de pausar. */
export const nowOf = (rn) => {
  if (rn.done) return lastP(rn).t;
  if (rn.pre) return 0;
  const n = (((rn.pausedAt || Date.now()) - rn.start) / 1000) * (rn.speed || 1);
  return Math.max(n, lastP(rn).t);
};

export const planT = (L, goal, d, strat) => {
  if (strat === 'neg') {
    const h = L / 2,
      p1 = (goal / L) * 1.012,
      p2 = (goal - p1 * h) / h;
    return d <= h ? d * p1 : h * p1 + (d - h) * p2;
  }
  return (d * goal) / L;
};

export const planD = (L, goal, t, strat) => {
  if (strat === 'neg') {
    const h = L / 2,
      p1 = (goal / L) * 1.012,
      p2 = (goal - p1 * h) / h,
      t1 = h * p1;
    return Math.min(L, t <= t1 ? t / p1 : h + (t - t1) / p2);
  }
  return Math.min(L, (t / goal) * L);
};

/* proyección: 60% ritmo de los últimos 5 km + 40% ritmo medio, con fatiga al final */
export function proj(rn, r) {
  const P = rn.pings,
    last = lastP(rn),
    b = baseP(rn),
    L = r.len || last.d,
    /* sin objetivo marcado se parte de 6:00/km (9:00/km en ultras) hasta tener datos propios */
    gp = rn.goal ? rn.goal / (L || 1) : L > 45000 ? 0.54 : 0.36,
    run = last.d - b.d;
  if (rn.done || !r.len) {
    const p = run > 50 ? (last.t - b.t) / run : 0;
    return { p, fin: last.t, lo: last.t, hi: last.t, last, eta: (d) => (d <= last.d ? null : null) };
  }
  let p = gp;
  if (run > 400) {
    const avg = (last.t - b.t) / run;
    let a = b;
    const win = Math.min(5000, L * 0.12);
    for (let j = P.length - 1; j >= 0; j--)
      if (last.d - P[j].d >= win) {
        a = P[j];
        break;
      }
    const rec = (last.t - a.t) / Math.max(1, last.d - a.d),
      w = Math.min(1, run / Math.min(6000, L * 0.15));
    p = (0.6 * rec + 0.4 * avg) * w + gp * (1 - w);
  }
  const rem = L - last.d,
    f0 = L * 0.66,
    fat = 1 + 0.035 * clamp((L - Math.max(last.d, f0)) / (L - f0), 0, 1),
    pr = p * fat;
  return {
    p: pr,
    fin: last.t + rem * pr,
    lo: last.t + rem * p * 0.985,
    hi: last.t + rem * pr * 1.045,
    last,
    eta: (d) => last.t + (d - last.d) * pr,
  };
}

export function estD(rn, r, pj) {
  const l = lastP(rn);
  if (rn.done || rn.pre || !pj.p) return l.d;
  return Math.min(r.len || Infinity, l.d + Math.min(90 * (rn.speed || 1), Math.max(0, nowOf(rn) - l.t)) / pj.p);
}

export function paceNow(rn) {
  const P = rn.pings,
    l = lastP(rn);
  if (P.length < 2) return 0;
  let a = P[0];
  for (let j = P.length - 1; j >= 0; j--)
    if (l.d - P[j].d >= (rn.free ? 200 : 800) || l.t - P[j].t >= (rn.free ? 60 : 240)) {
      a = P[j];
      break;
    }
  return l.d - a.d > 30 ? (l.t - a.t) / (l.d - a.d) : 0;
}

export const paceAvg = (rn) => {
  const l = lastP(rn),
    b = baseP(rn);
  return l.d - b.d > 50 ? (l.t - b.t) / (l.d - b.d) : 0;
};

export function splits(rn, L, step = 1000) {
  const P = rn.pings;
  if (P.length < 2) return [];
  const b = P[0],
    max = lastP(rn).d,
    out = [];
  let i = 1,
    pt = b.t,
    pm = b.d;
  const marks = [];
  for (let k = (Math.floor(b.d / step) + 1) * step; k < (L || max) - 1 && k <= max; k += step) marks.push(k);
  if (L && max >= L - 0.5) marks.push(L);
  for (const m of marks) {
    while (i < P.length - 1 && P[i].d < m) i++;
    const a = P[i - 1],
      c = P[i],
      t = a.t + (c.t - a.t) * ((m - a.d) / (c.d - a.d || 1));
    out.push({ m, t, split: t - pt, dist: m - pm });
    pt = t;
    pm = m;
  }
  return out;
}

export function timeAt(rn, d) {
  const P = rn.pings;
  if (!P.length || d < P[0].d || d > lastP(rn).d) return null;
  for (let i = 1; i < P.length; i++)
    if (P[i].d >= d) {
      const a = P[i - 1],
        c = P[i];
      return a.t + (c.t - a.t) * ((d - a.d) / (c.d - a.d || 1));
    }
  return lastP(rn).t;
}

export const vsPlan = (rn, r) => {
  const l = lastP(rn);
  return rn.goal && r.len && l.d > 300 && baseP(rn).d < 50 ? l.t - planT(r.len, rn.goal, l.d, rn.strat) : null;
};

export function predict(pb) {
  const v = (pb || []).filter((e) => e.m >= 9500 && e.s > 0).map((e) => e.s * Math.pow(42195 / e.m, 1.06));
  return v.length ? { lo: Math.min(...v), hi: Math.max(...v) } : null;
}

/** Por debajo de esta velocidad (m/s) se considera que está parado: no cuenta como tiempo en movimiento. */
const MOVING = 0.5;

/** Tiempo en movimiento (s): suma de los tramos entre puntos en los que avanzó, como Strava. */
export function movingTime(rn) {
  const P = rn.pings;
  let s = 0;
  for (let i = 1; i < P.length; i++) {
    const dt = P[i].t - P[i - 1].t,
      dd = P[i].d - P[i - 1].d;
    if (dt > 0 && !P[i].b && dd / dt >= MOVING) s += dt;
  }
  return s;
}

/** Ritmo medio en movimiento (s/m). 0 si aún no hay distancia suficiente. */
export function movingPace(rn) {
  const d = lastP(rn).d - baseP(rn).d,
    t = movingTime(rn);
  return d > 50 && t > 0 ? t / d : 0;
}

/** Altitud (m) en el metro `d`, interpolada entre los puntos que la tienen. */
function altAt(P, d) {
  let a = null;
  for (const p of P) {
    if (p.al == null) continue;
    if (p.d >= d) return a && p.d > a.d ? a.al + ((p.al - a.al) * (d - a.d)) / (p.d - a.d) : p.al;
    a = p;
  }
  return a ? a.al : null;
}

/** Desnivel positivo (m), filtrando el ruido del GPS con un umbral de 3 m. */
export function elevGain(rn) {
  let g = 0,
    ref = null;
  for (const p of rn.pings) {
    if (p.al == null) continue;
    if (ref == null) ref = p.al;
    else if (p.al - ref >= 3) {
      g += p.al - ref;
      ref = p.al;
    } else if (ref - p.al >= 3) ref = p.al;
  }
  return g;
}

/**
 * Parciales tipo Strava: uno por kilómetro (o por `step`) más el tramo en curso.
 * Cada uno: { n, m, dist, split, pace, elev, partial }. `elev` es null si no hay altitud.
 */
export function kmSplits(rn, L = 0, step = 1000) {
  const P = rn.pings,
    out = [],
    l = lastP(rn);
  if (P.length < 2) return out;
  const hasAlt = P.some((p) => p.al != null),
    full = splits(rn, L, step);
  let from = P[0].d;
  full.forEach((s, i) => {
    out.push({
      n: i + 1,
      m: s.m,
      dist: s.dist,
      split: s.split,
      pace: s.split / s.dist,
      elev: hasAlt ? altAt(P, s.m) - altAt(P, s.m - s.dist) : null,
      partial: false,
    });
    from = s.m;
  });
  const rest = l.d - from;
  if (rest > 30 && !(L && from >= L - 0.5)) {
    const t0 = full.length ? full[full.length - 1].t : P[0].t,
      split = l.t - t0;
    out.push({
      n: full.length + 1,
      m: l.d,
      dist: rest,
      split,
      pace: split / rest,
      elev: hasAlt ? altAt(P, l.d) - altAt(P, from) : null,
      partial: true,
    });
  }
  return out;
}
