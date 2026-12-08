/**
 * Flujo de empezar a correr: comprueba el GPS y la distancia al recorrido antes de la cuenta atrás.
 */
import { ensureRace } from '../../services/catalog.js';
import { ui } from '../../ports.js';
import { $ } from '../../lib/dom.js';
import { fDist } from '../../lib/format.js';
import { snap } from '../../lib/geo.js';
import { S } from '../../state/store.js';
import { FREE, race } from '../../state/races.js';
import { begin, getPos, running } from '../../services/recorder.js';
import { clearToast, ov, sheet, toast } from '../components/overlay.js';
import { openRunner } from '../screens/tracker.js';

/* decide cómo empezar: carrera, libre o prueba */
export async function startRun(mode) {
  if (running()) {
    openRunner('me');
    return;
  }
  const r = mode === 'free' ? FREE : race(S.raceId);
  if (!r) {
    ui.setTab('car');
    return toast('Elige primero una carrera');
  }
  if (mode === 'sim') return countdown(() => begin('sim', r, null));
  toast('Buscando GPS…', 9500);
  const pos = await getPos();
  clearToast();
  if (!pos)
    return sheet('Sin señal GPS', 'Puedes empezar igual: la posición se engancha en cuanto haya señal.', [
      { t: 'Empezar igualmente', act: 'go', id: mode + '!' },
      { t: 'Prueba simulada', act: 'go', id: 'sim' },
    ]);
  if (mode === 'race') {
    const s = snap(r, pos.la, pos.lo);
    if (s.off > 1000)
      return sheet(`Estás a ${fDist(s.off)} del recorrido`, 'Para grabar desde aquí usa el modo libre.', [
        { t: 'Modo libre', act: 'go', id: 'free' },
        { t: 'Prueba simulada', act: 'go', id: 'sim' },
        { t: 'Empezar igualmente', act: 'go', id: 'race!' },
      ]);
  }
  countdown(() => begin(mode, r, pos));
}

export function countdown(fn) {
  ov(`<div class="cd"><b id="cdn">3</b></div>`);
  let n = 3;
  const iv = setInterval(() => {
    n--;
    const b = $('#cdn');
    if (n > 0 && b) {
      b.textContent = n;
      b.style.animation = 'none';
      void b.offsetWidth;
      b.style.animation = '';
    } else {
      clearInterval(iv);
      ov('');
      fn();
    }
  }, 1000);
}

/**
 * Botón principal "Correr": empieza ya. Antes mira el GPS: si estás junto a una carrera de hoy
 * (o de tu carrera elegida), pregunta si la quieres grabar como esa carrera.
 */
export async function quickStart() {
  if (running()) return openRunner('me');
  toast('Buscando GPS…', 7000);
  const pos = await getPos(6500);
  clearToast();
  if (!pos) {
    toast('Sin GPS aún: la ruta empieza en cuanto haya señal', 4000);
    return countdown(() => begin('free', FREE, null));
  }
  const hit = await nearbyRace(pos);
  if (hit)
    return sheet(`¿Estás en ${hit.r.name}?`, hit.s.d < 150 ? 'Estás en la salida.' : `Estás en el km ${fK(hit.s.d, 1)} del recorrido.`, [
      { t: 'Sí, grabar la carrera', act: 'raceGo', id: hit.r.id, ic: I.flag },
      { t: 'No, correr libre', act: 'go', id: 'free', ic: I.free },
    ]);
  countdown(() => begin('free', FREE, pos));
}

/** Carrera cuyo recorrido pasa a menos de 300 m de ti: la elegida o una del catálogo de hoy (±1 día). */
async function nearbyRace(pos) {
  const t0 = new Date().setHours(0, 0, 0, 0),
    ids = new Set();
  if (S.raceId) ids.add(S.raceId);
  for (const x of S.catalog) {
    if (!x.date) continue;
    const d = new Date(x.date + 'T00:00').getTime();
    if (Math.abs(d - t0) <= 864e5) ids.add(x.id);
  }
  for (const id of ids) {
    const r = race(id) || (await ensureRace(id));
    if (!r || !r.pts) continue;
    const s = snap(r, pos.la, pos.lo);
    if (s.off < 300) return { r, s };
  }
  return null;
}
