/**
 * Formato de tiempos, ritmos, distancias y fechas para mostrar.
 */
const pad = (n) => String(n).padStart(2, '0');

export const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const fT = (s) => {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
};

export const fP = (p) => {
  if (!isFinite(p) || p <= 0 || p > 1.5) return '–:––';
  const s = Math.round(p * 1000);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
};

export const fK = (m, d = 1) => (m / 1000).toFixed(d).replace('.', ',');

export const fKm = (m) => fK(m, m >= 100000 || Math.abs(m / 1000 - Math.round(m / 1000)) < 0.05 ? 0 : 1);

export const fDist = (m) =>
  m >= 10000 ? Math.round(m / 1000) + ' km' : m >= 1000 ? fK(m) + ' km' : Math.round(m) + ' m';

export const fC = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const fD = (s) => (s < 0 ? '−' : '+') + fT(Math.abs(s));

export const ini = (n) =>
  String(n || '?')
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

export const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

export const fDay = (ms) => {
  const d = new Date(ms);
  return `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
};

export const fCode = (c) => c.slice(0, 4) + '-' + c.slice(4);

/** Cuándo pasó algo, en corto: "Hoy · 16:02", "Ayer · 9:15", "lun 7 dic · 8:30". */
export const fWhen = (ms) => {
  const d = new Date(ms),
    t0 = new Date().setHours(0, 0, 0, 0),
    n = Math.round((new Date(ms).setHours(0, 0, 0, 0) - t0) / 864e5),
    hh = d.getHours() + ':' + pad(d.getMinutes());
  return (n === 0 ? 'Hoy' : n === -1 ? 'Ayer' : DAYS[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MON[d.getMonth()]) + ' · ' + hh;
};
