/**
 * Registro de recorridos cargados en memoria y su caché local.
 */
import { LS } from '../lib/storage.js';
import { prep } from '../lib/geo.js';
import { decPoly } from '../lib/polyline.js';
import { VLC_META, VLC_POLY, VLC_ROW } from '../data/valencia.js';
import { AID } from '../data/aid.js';
import { hav } from '../lib/geo.js';
import { hm, kindOf } from '../domain/course.js';
import { S, save } from './store.js';

export const RC = {};

export const FREE = { id: 'free', name: 'Modo libre', free: true, len: 0, kind: 'free' };

function mkRace(row, poly) {
  let pts = typeof poly === 'string' ? decPoly(poly) : poly;
  const m = row.meta || {},
    info = AID[row.id];
  /* recorrido al revés respecto a la salida oficial */
  if (info && info.startAt && pts.length > 1 && hav(pts[pts.length - 1], info.startAt) < hav(pts[0], info.startAt)) pts = pts.slice().reverse();
  const day = row.date ? new Date(row.date + 'T00:00').getTime() : null;
  const r = (RC[row.id] = prep({
    id: row.id,
    name: row.name,
    city: row.city || '',
    country: row.country || '',
    kind: row.kind || kindOf(row.dist_m),
    date: day != null ? hm(m.start || '09:00', day) : null,
    day,
    pts,
    target: row.dist_m,
    mine: !!row.mine,
    ...m,
  }));
  /* avituallamientos oficiales (data/aid.js), en proporción a la longitud del recorrido cargado */
  if (info) {
    r.aidInfo = info;
    r.aid = info.pts.map(([km, name]) => [Math.round((km / info.total) * r.len) / 1000, name]);
  }
  return r;
}

mkRace({ ...VLC_ROW, meta: VLC_META }, VLC_POLY);

export function race(id) {
  if (id === 'free') return FREE;
  if (RC[id]) return RC[id];
  const c = LS.get('brodi.c.' + id);
  if (c && c.poly) {
    try {
      return mkRace(c.row, c.poly);
    } catch (e) {}
  }
  return null;
}

export function cacheRace(row, poly) {
  LS.set('brodi.c.' + row.id, { row, poly });
  return mkRace(row, poly);
}

if (S.raceId && !race(S.raceId) && !catRow(S.raceId)) S.raceId = null;

save();

export function goalFor(id) {
  if (S.goals[id]) return S.goals[id];
  if (id === 'vlc') return 10799;
  const r = race(id);
  return r && r.len ? Math.round((r.len * (r.kind === 'ultra' ? 0.48 : 0.33)) / 60) * 60 : 3600;
}

export function catRow(id) {
  return id === 'vlc' ? VLC_ROW : S.catalog.find((x) => x.id === id) || (LS.get('brodi.c.' + id) || {}).row || null;
}
