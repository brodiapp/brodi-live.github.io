/**
 * Catálogo de carreras: listado, búsqueda en el servidor, carga de recorridos e importación de GPX.
 */
import { ui } from '../ports.js';
import { fK, norm } from '../lib/format.js';
import { prep, simplify } from '../lib/geo.js';
import { encPoly } from '../lib/polyline.js';
import { kindOf } from '../domain/course.js';
import { runtime } from '../state/runtime.js';
import { S, save } from '../state/store.js';
import { cacheRace, race } from '../state/races.js';
import { push } from './sync.js';

const loading = {};

const COLS = 'id,name,city,country,kind,dist_m,date,meta';

export async function refreshCatalog() {
  try {
    const { data, error } = await runtime.sb.from('races').select(COLS).order('name').limit(400);
    if (!error && data) {
      S.catalog = data;
      save();
      if (S.tab === 'car') ui.renderCar();
      else if (S.tab === 'hoy') ui.refresh();
    }
  } catch (e) {}
}

export async function searchRaces(q) {
  try {
    const { data } = await runtime.sb
      .from('races')
      .select(COLS)
      .ilike('search', '%' + norm(q).replace(/ /g, '%') + '%')
      .order('name')
      .limit(40);
    return data || [];
  } catch (e) {
    return [];
  }
}

export function ensureRace(id) {
  if (id === 'free' || race(id)) return Promise.resolve(race(id));
  if (!runtime.sb) return Promise.resolve(null);
  if (loading[id]) return loading[id];
  return (loading[id] = (async () => {
    try {
      const { data } = await runtime.sb
        .from('races')
        .select(COLS + ',poly')
        .eq('id', id)
        .maybeSingle();
      if (data && data.poly) {
        const { poly, ...row } = data;
        const r = cacheRace(row, poly);
        ui.refresh(true);
        return r;
      }
    } catch (e) {}
    delete loading[id];
    return null;
  })());
}

export async function addRace(name, pts) {
  if (pts.length < 2) return ui.toast('Sin puntos');
  const sp = simplify(pts, 4),
    poly = encPoly(sp),
    tmp = prep({ pts: sp }),
    id =
      'u' +
      Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36))
        .join('')
        .slice(0, 9);
  const row = {
    id,
    name: name.slice(0, 60),
    city: '',
    country: '',
    kind: kindOf(tmp.len),
    dist_m: Math.round(tmp.len),
    date: null,
    meta: {},
    mine: true,
  };
  cacheRace(row, poly);
  S.catalog.unshift(row);
  S.raceId = id;
  save();
  ui.toast(`${row.name} · ${fK(tmp.len, 2)} km`);
  ui.setTab('hoy');
  try {
    if (runtime.sb && runtime.myId) {
      const { mine, ...ins } = row;
      await runtime.sb.from('races').insert({ ...ins, search: norm(name), poly });
      push();
    }
  } catch (e) {}
}

export function importGPX(f) {
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const x = new DOMParser().parseFromString(String(rd.result), 'application/xml');
      const pts = [...x.querySelectorAll('trkpt,rtept')]
        .map((n) => [+n.getAttribute('lat'), +n.getAttribute('lon')])
        .filter((p) => isFinite(p[0]) && isFinite(p[1]));
      const nm = (
        x.querySelector('metadata>name,trk>name,rte>name')?.textContent || f.name.replace(/\.gpx$/i, '')
      ).trim();
      addRace(nm || 'Recorrido', pts);
    } catch (e) {
      ui.toast('GPX no válido');
    }
  };
  rd.readAsText(f);
}
