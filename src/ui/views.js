/**
 * Mapas vivos de cada pantalla y carrera de contexto.
 */
import { $ } from '../lib/dom.js';
import { S } from '../state/store.js';
import { race } from '../state/races.js';
import { runners, scene } from '../state/selectors.js';
import { runtime } from '../state/runtime.js';
import { running } from '../services/recorder.js';
import { MapV } from './components/mapview.js';
import { vivoRace } from './screens/live.js';

/** Mapas vivos: `stage` es el mapa a pantalla completa de ordenador; los demás son los de cada pantalla en móvil. */
export const views = { stage: null, heroMap: null, vivoMap: null, tMap: null };

/** Tu última lectura de GPS si estás grabando de verdad (no en prueba) y tiene menos de 30 s. */
export function myFix() {
  const f = runtime.lastFix;
  return running() && !S.me.sim && f && Date.now() - f.ts < 30000 ? f : null;
}
/** Lectura de GPS para un mapa que pinta esta lista de corredores. */
export const fixFor = (list) => (list.some((x) => x.me) ? myFix() : null);

export const trkOpen = () => $('#trk').classList.contains('on');

function ctxRace() {
  return trkOpen() ? S.trk.raceId : S.tab === 'vivo' ? vivoRace() : S.me ? S.me.raceId : S.raceId;
}

export function stageUpdate() {
  if (!views.stage) return;
  const rid = ctxRace(),
    r = race(rid),
    focus = trkOpen() ? S.trk.rid : S.tab === 'vivo' ? S.focus : S.me ? 'me' : null;
  views.stage.setRace(r && r.pts ? r : null);
  const list = trkOpen() ? scene(rid, S.trk.rid) : runners().filter((x) => x.raceId === rid);
  views.stage.update(list, focus, fixFor(list));
}

export function mkMap(el, o) {
  const m = new MapV(el, o);
  requestAnimationFrame(() => {
    if (m.dead) return;
    m.size();
    if (!m.fitted) m.fit(true);
  });
  return m;
}
