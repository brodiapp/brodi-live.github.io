/**
 * Reglas de un recorrido: tipo de carrera, cajones de salida, avituallamientos y puntos de control.
 * Funciones puras.
 */
export const KIND = { marathon: 'Maratón', half: 'Media', '10k': '10K', ultra: 'Ultra', other: 'Otra' };

export const kindOf = (m) =>
  m >= 41500 && m <= 43200
    ? 'marathon'
    : m >= 20500 && m <= 21700
      ? 'half'
      : m >= 9400 && m <= 11000
        ? '10k'
        : m > 43200
          ? 'ultra'
          : 'other';

const RACE_DAY = new Date(2026, 11, 6).getTime();

export const hm = (s, day = RACE_DAY) => {
  const [h, m] = s.split(':');
  return day + (+h * 3600 + +m * 60) * 1000;
};

export const AIDTX = ['Agua · isotónico', 'Agua · isotónico · plátano · orejones'];

export function wave(r, goal) {
  if (!r || !r.waves) return null;
  let w = r.waves[0];
  for (const x of r.waves) if (goal >= x[0]) w = x;
  return w;
}

export function waveStart(r, goal) {
  const w = wave(r, goal);
  return w && r.day ? hm(w[1], r.day) : (r && r.date) || Date.now();
}

export function courseItems(r) {
  const o = [];
  (r.poi || []).forEach((p) => o.push({ km: p[0], k: 'poi', n: p[1] }));
  (r.aid || []).forEach((a) => o.push({ km: a[0], k: 'aid', a }));
  (r.gel || []).forEach((g) => o.push({ km: g, k: 'gel' }));
  return o.sort((a, b) => a.km - b.km);
}

export function checkpoints(r) {
  const L = r.len,
    st = L > 60000 ? 20000 : L > 25000 ? 5000 : L > 12000 ? 5000 : L > 6000 ? 2000 : 1000,
    o = [];
  for (let d = st; d < L - st * 0.4; d += st) o.push({ d, n: 'Km ' + d / 1000 });
  if (r.kind === 'marathon') o.push({ d: 21097.5, n: 'Media' });
  o.push({ d: L, n: 'Meta' });
  return o.sort((a, b) => a.d - b.d);
}
