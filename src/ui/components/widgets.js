/**
 * Piezas pequeñas reutilizables: título grande, avatar, anillo de progreso, miniatura del recorrido.
 */
import { clamp } from '../../lib/math.js';
import { esc } from '../../lib/dom.js';
import { ini } from '../../lib/format.js';

/* miniatura sin teselas para listas */
export function thumbSVG(r) {
  if (!r || !r.xy) return '';
  let a = 1e9,
    b = 1e9,
    c = -1e9,
    d = -1e9;
  for (const [x, y] of r.xy) {
    a = Math.min(a, x);
    b = Math.min(b, -y);
    c = Math.max(c, x);
    d = Math.max(d, -y);
  }
  const w = c - a || 1,
    h = d - b || 1,
    s = 36 / Math.max(w, h),
    ox = (48 - w * s) / 2,
    oy = (48 - h * s) / 2,
    st = Math.max(1, Math.floor(r.xy.length / 120));
  const P = r.xy
    .filter((_, i) => i % st === 0 || i === r.xy.length - 1)
    .map(([x, y], i) => (i ? 'L' : 'M') + (ox + (x - a) * s).toFixed(1) + ' ' + (oy + (-y - b) * s).toFixed(1))
    .join('');
  return `<svg viewBox="0 0 48 48"><path d="${P}" fill="none" stroke="var(--route)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

export function ringSVG(f, sz = 44, w = 4.5, col = 'var(--acc)') {
  const r = (sz - w) / 2,
    c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 ${sz} ${sz}" style="width:${sz}px;height:${sz}px"><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="var(--fill)" stroke-width="${w}"/><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${(c * clamp(f, 0, 1)).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${sz / 2} ${sz / 2})"/></svg>`;
}

export const lt = (title, sub, right = '') =>
  `<div class="lt"><div>${sub ? `<small>${sub}</small>` : ''}<h1>${title}</h1></div>${right}</div>`;

/** Avatar: foto de Strava si la hay; si no, iniciales. */
export const av = (name, cls = '', me = false, url = null) =>
  `<span class="av ${cls}${me ? ' me' : ''}${url ? ' ph' : ''}">${url ? `<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('ph');this.remove()">` : ''}<i>${esc(ini(name))}</i></span>`;

/** Mini mapa de una ruta: puntos [lat, lon] → SVG. */
export function trackSVG(pts, w = 120, h = 80) {
  if (!pts || pts.length < 2) return '';
  const k = Math.cos((pts[0][0] * Math.PI) / 180),
    xy = pts.map(([la, lo]) => [lo * k, -la]);
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const [x, y] of xy) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y) }
  const s = Math.min((w - 16) / (c - a || 1e-9), (h - 16) / (d - b || 1e-9)),
    ox = (w - (c - a) * s) / 2, oy = (h - (d - b) * s) / 2,
    st = Math.max(1, Math.floor(xy.length / 200)),
    P = xy.filter((_, i) => i % st === 0 || i === xy.length - 1).map(([x, y], i) => (i ? 'L' : 'M') + (ox + (x - a) * s).toFixed(1) + ' ' + (oy + (y - b) * s).toFixed(1)).join('');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet"><path d="${P}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
