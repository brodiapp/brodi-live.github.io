/**
 * Flujo de empezar a correr: comprueba el GPS y la distancia al recorrido antes de la cuenta atrás.
 */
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
