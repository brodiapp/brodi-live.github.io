/**
 * Avituallamientos: hora estimada de paso y margen con el corte, ajustando por desnivel.
 *
 * Método (RAP, ritmo ajustado a pendiente):
 * 1. El recorrido se convierte en "metros de esfuerzo": cada tramo de 250 m vale más o menos según su
 *    pendiente. Subida: coste energético de Minetti et al. (2002) relativo al llano. Bajada: la mitad del
 *    ahorro que da Minetti (en la práctica nadie baja tan rápido como dice el modelo, menos aún en trail).
 * 2. El ritmo del corredor se expresa en segundos por metro de esfuerzo (su "ritmo en llano"):
 *    60 % el del tramo desde el último avituallamiento + 40 % el de toda la carrera.
 * 3. La hora de cada avituallamiento siguiente = ahora + esfuerzo que falta × ese ritmo.
 * Puro: sin DOM ni red. Se porta a Swift 1:1 con los tests de tests/unit/aid.test.js.
 */
import { lastP, timeAt } from './runner.js';

export const STEP = 250;

/** Coste de correr con pendiente g (tanto por uno) relativo al llano. */
export function effortFactor(g) {
  const x = Math.max(-0.45, Math.min(0.45, g)),
    c = 155.4 * x ** 5 - 30.4 * x ** 4 - 43.3 * x ** 3 + 46.3 * x ** 2 + 19.5 * x + 3.6,
    f = c / 3.6;
  return x >= 0 ? f : 1 - (1 - f) / 2;
}

/** "h:mm:ss" → segundos. */
export const hms = (s) => String(s).split(':').reduce((a, v) => a * 60 + +v, 0);

/**
 * Perfil del recorrido a partir de altitudes cada STEP metros.
 * @param {number[]} ele altitud (m) en 0, 250, 500… m
 * @param {number} len longitud del recorrido (m)
 * @returns {{len:number, E:number[], up:number[], dn:number[], ele:number[]}} acumulados por muestra
 */
export function profile(ele, len) {
  /* sin suavizar: cada 250 m el desnivel acumulado ya cuadra con el oficial (185: 3.220 m frente a 3.500);
     suavizando se perdía la mitad */
  const s = ele;
  const E = [0],
    up = [0],
    dn = [0];
  for (let i = 1; i < s.length; i++) {
    const dz = s[i] - s[i - 1],
      dx = Math.min(STEP, len - (i - 1) * STEP) || STEP;
    E.push(E[i - 1] + dx * effortFactor(dz / dx));
    up.push(up[i - 1] + Math.max(0, dz));
    dn.push(dn[i - 1] + Math.max(0, -dz));
  }
  return { len, E, up, dn, ele: s };
}

/** Valor acumulado `arr` en la distancia d (m), interpolado. */
export function cumAt(arr, d) {
  const x = Math.max(0, d) / STEP,
    i = Math.min(arr.length - 1, Math.floor(x)),
    j = Math.min(arr.length - 1, i + 1);
  return arr[i] + (arr[j] - arr[i]) * (x - i);
}

/** Esfuerzo acumulado (metros equivalentes en llano) hasta d; sin perfil, la propia distancia. */
export const effortAt = (P, d) => (P ? cumAt(P.E, d) : d);

/** Ola de salida que corresponde a una hora de salida real (la más cercana). */
export function waveFor(info, startMs) {
  const W = info.waves || [];
  if (!W.length) return null;
  if (!startMs) return W[0];
  const dt = new Date(startMs),
    m = dt.getHours() * 60 + dt.getMinutes();
  return W.reduce((a, w) => (Math.abs(hms(w.start + ':00') / 60 - m) < Math.abs(hms(a.start + ':00') / 60 - m) ? w : a), W[0]);
}

/**
 * Plan de paso por avituallamientos.
 * @param {object} rn corredor (pings con t en s y d en m; goal en s o 0; start en ms)
 * @param {{len:number}} r carrera
 * @param {object} info entrada de data/aid.js
 * @param {object|null} P perfil (profile()) o null si aún no hay altitudes
 * @param {number} defPace s/m en llano si no hay datos ni objetivo
 */
export function aidPlan(rn, r, info, P, defPace) {
  const L = r.len,
    scale = L / (info.total * 1000),
    wave = waveFor(info, rn.start),
    pts = info.pts.map(([km, name], i) => ({ i, km, name, d: Math.min(L, km * 1000 * scale), cut: wave ? hms(wave.cut[i]) : null }));
  pts.push({ i: pts.length, km: info.total, name: 'Meta', d: L, cut: wave ? hms(wave.cut[wave.cut.length - 1]) : null, fin: true });
  const l = lastP(rn),
    started = !rn.pre && rn.pings.length > 0,
    D = started ? l.d : 0,
    T = started ? l.t : 0,
    ED = effortAt(P, D),
    EL = effortAt(P, L);
  /* ritmo en llano: datos propios si hay ≥1 km; si no, objetivo; si no, el de por defecto */
  let rap = rn.goal ? rn.goal / EL : defPace,
    src = rn.goal ? 'goal' : 'def';
  if (D >= 1000 && ED > 0) {
    const all = T / ED,
      prev = pts.filter((p) => p.d <= D && !p.fin).pop(),
      tA = prev ? timeAt(rn, prev.d) : null,
      eA = prev ? effortAt(P, prev.d) : 0,
      recent = prev && tA != null && ED - eA > 1500 ? (T - tA) / (ED - eA) : null;
    rap = recent ? 0.6 * recent + 0.4 * all : all;
    src = recent ? 'recent' : 'all';
  }
  let prevD = 0,
    prevT = 0;
  const rows = pts.map((p) => {
    const passed = started && p.d <= D,
      t = passed ? (timeAt(rn, p.d) ?? T) : T + (effortAt(P, p.d) - ED) * rap,
      seg = {
        from: prevD,
        dist: p.d - prevD,
        up: P ? cumAt(P.up, p.d) - cumAt(P.up, prevD) : null,
        dn: P ? cumAt(P.dn, p.d) - cumAt(P.dn, prevD) : null,
        effort: effortAt(P, p.d) - effortAt(P, prevD),
        t: t - prevT,
      };
    prevD = p.d;
    prevT = t;
    return { ...p, passed, t, margin: p.cut != null ? p.cut - t : null, seg };
  });
  return { rows, rap, src, wave, next: rows.find((x) => !x.passed) || null };
}
