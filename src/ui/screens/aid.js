/**
 * Avituallamientos en la ficha de un corredor o de un recorrido: hora de paso estimada (o real),
 * margen con el corte y detalle de cada tramo. El cálculo vive en domain/aid.js.
 */
import { esc } from '../../lib/dom.js';
import { fC, fKm, fP, fT } from '../../lib/format.js';
import { hms } from '../../domain/aid.js';
import { hasAid, planFor } from '../../state/aid.js';
import { S } from '../../state/store.js';
import { goalFor } from '../../state/races.js';
import { I } from '../components/icons.js';
import { lsheet } from '../components/overlay.js';
import { clockAt } from '../present.js';

/** Quien todavía no ha salido: plan con su liebre (o el ritmo por defecto) desde la hora de salida. */
function ghost(r, plan0) {
  const w = plan0 && plan0.wave,
    start = r.day != null ? (w ? r.day + (hms(w.start + ':00') / 60) * 60000 : r.date) : 0;
  return { pings: [], pre: true, goal: S.goals[r.id] || goalFor(r.id) || 0, start, speed: 1, id: 'plan' };
}

function planOf(rn, r) {
  if (!hasAid(r)) return null;
  if (rn) return { rn, plan: planFor(rn, r) };
  const g0 = ghost(r, null),
    p0 = planFor(g0, r),
    g = ghost(r, p0);
  return { rn: g, plan: planFor(g, r) };
}

const sign = (s) => (s >= 0 ? '+' : '−') + fT(Math.abs(s));
const mgCls = (m) => (m < 0 ? 'bad' : m < 900 ? 'warn' : 'ok');

/** Sección "Avituallamientos" (vacía si la carrera no tiene datos oficiales). */
export function aidSection(rn, r) {
  const o = planOf(rn, r);
  if (!o) return '';
  const { plan } = o,
    clock = (t) => (o.rn.start ? fC(clockAt(o.rn, t)) : fT(t));
  return `<div class="sec"><h2>Avituallamientos</h2><span class="num">${plan.rows.length - 1}</span></div><div class="grp">${plan.rows
    .map(
      (x, i) =>
        `<button class="row aidr${x.passed ? ' done' : ''}" data-act="aidInfo" data-id="${i}"><span class="aid">${x.fin ? I.flag : I.drop}</span><div class="tx"><b>${esc(x.name)}</b><i class="num">Km ${fKm(x.d)}${x.seg.up != null ? ' · +' + Math.round(x.seg.up) + ' m' : ''}</i></div><div class="rt"><b class="num">${x.passed ? 'Pasó ' : ''}${clock(x.t)}</b>${x.margin != null && !x.passed ? `<i class="mg ${mgCls(x.margin)} num">${sign(x.margin)}</i>` : ''}</div></button>`,
    )
    .join('')}</div>`;
}

/** Una línea para la tarjeta: próximo avituallamiento y su hora. */
export function aidNext(rn, r) {
  if (!rn || rn.done || rn.pre || !hasAid(r)) return '';
  const p = planFor(rn, r),
    x = p && p.next;
  if (!x) return '';
  return `<div class="nx num">${I.drop}<b>${esc(x.name)}</b><span>${fC(clockAt(rn, x.t))}</span>${x.margin != null ? `<i class="mg ${mgCls(x.margin)}">${sign(x.margin)}</i>` : ''}</div>`;
}

/** Detalle de un tramo: de dónde a dónde, desnivel, tiempo y ritmo previstos, corte. */
export function aidSheet(rn, r, i) {
  const o = planOf(rn, r);
  if (!o) return;
  const x = o.plan.rows[+i];
  if (!x) return;
  const prev = +i > 0 ? o.plan.rows[+i - 1].name : 'Salida',
    s = x.seg,
    clock = (t) => (o.rn.start ? fC(clockAt(o.rn, t)) : fT(t)),
    row = (k, v, cls = '') => `<div class="row"><div class="tx"><b>${k}</b></div><div class="rt num ${cls}">${v}</div></div>`;
  lsheet(
    'aid',
    x.name,
    `<div class="grp gap">${row('Tramo', esc(prev) + ' → ' + esc(x.name))}${row('Distancia', fKm(s.dist) + ' km')}${
      s.up != null ? row('Desnivel', '+' + Math.round(s.up) + ' / −' + Math.round(s.dn) + ' m') : ''
    }${row(x.passed ? 'Tiempo del tramo' : 'Tiempo previsto', fT(s.t))}${row('Ritmo', fP(s.t / s.dist) + ' /km')}${
      x.passed ? '' : row('Ritmo en llano', fP(o.plan.rap) + ' /km')
    }</div><div class="grp">${row(x.passed ? 'Pasó' : 'Llegada', clock(x.t))}${row('Desde la salida', fT(x.t))}${
      x.cut != null ? row('Corte', clock(x.cut) + ' · ' + fT(x.cut)) + (x.passed ? '' : row('Margen', sign(x.margin), mgCls(x.margin))) : ''
    }</div>`,
  );
}
