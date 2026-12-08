/**
 * Cuándo es la próxima edición de una carrera del catálogo. Función pura.
 *
 * - Si tiene fecha y aún no ha pasado: esa fecha (exacta).
 * - Si no, la misma fecha un año después de la última edición conocida (meta.last), marcada como "por confirmar".
 * - meta.next ('AAAA-MM') fuerza el mes cuando se sabe el mes pero no el día.
 */
export const REGION = {
  ES: 'es',
  GB: 'eu', UK: 'eu', IE: 'eu', FR: 'eu', DE: 'eu', IT: 'eu', PT: 'eu', NL: 'eu', BE: 'eu', LU: 'eu', CH: 'eu', AT: 'eu',
  DK: 'eu', NO: 'eu', SE: 'eu', FI: 'eu', IS: 'eu', PL: 'eu', CZ: 'eu', SK: 'eu', HU: 'eu', SI: 'eu', HR: 'eu', GR: 'eu',
  RO: 'eu', BG: 'eu', EE: 'eu', LV: 'eu', LT: 'eu', MT: 'eu', CY: 'eu', TR: 'eu', AD: 'eu', MC: 'eu',
};
export const regionOf = (country) => REGION[String(country || '').toUpperCase()] || 'world';

const day = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getTime();
};

/**
 * @param {{date?: string|null, meta?: {last?: string, next?: string}}} x  fila del catálogo
 * @param {number} today  medianoche de hoy (ms)
 * @returns {{ts: number, exact: boolean, ym: string, last: string|null}|null}
 */
export function nextEdition(x, today) {
  const m = (x && x.meta) || {},
    ym = (t) => {
      const d = new Date(t);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    };
  if (x.date && day(x.date) >= today) return { ts: day(x.date), exact: true, ym: ym(day(x.date)), last: null };
  if (m.next) return { ts: day(m.next + '-01'), exact: false, ym: m.next, last: m.last || x.date || null };
  const last = m.last || x.date;
  if (!last) return null;
  const L = new Date(day(last));
  let y = L.getFullYear() + 1;
  while (new Date(y, L.getMonth(), L.getDate()).getTime() < today) y++;
  const ts = new Date(y, L.getMonth(), L.getDate()).getTime();
  return { ts, exact: false, ym: ym(ts), last };
}
