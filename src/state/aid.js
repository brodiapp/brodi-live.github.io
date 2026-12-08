/**
 * Plan de avituallamientos de un corredor: junta los datos oficiales (data/aid.js),
 * el perfil de altitud (data/ele.js) y el cálculo puro (domain/aid.js).
 */
import { ELE } from '../data/ele.js';
import { aidPlan, profile } from '../domain/aid.js';

const PC = {};

/** Perfil de altitud del recorrido (o null si no lo tenemos). */
export function profileOf(r) {
  if (!r || !ELE[r.id]) return null;
  const k = r.id + ':' + Math.round(r.len);
  return PC[k] || (PC[k] = profile(ELE[r.id], r.len));
}

/** ¿Tiene esta carrera avituallamientos oficiales? */
export const hasAid = (r) => !!(r && r.aidInfo && r.len);

/** Plan para un corredor (o para alguien que aún no ha salido). */
export function planFor(rn, r) {
  if (!hasAid(r)) return null;
  return aidPlan(rn, r, r.aidInfo, profileOf(r), r.len > 45000 ? 0.54 : 0.36);
}
