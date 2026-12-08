/**
 * Conexión con Strava a través de la función de servidor `strava`.
 */
import { NS, REDIR, STRAVA_ID } from '../config.js';
import { ui } from '../ports.js';
import { fDay } from '../lib/format.js';
import { runtime } from '../state/runtime.js';
import { S, save } from '../state/store.js';
import { fn } from './backend.js';
import { push } from './sync.js';

let claiming = false;

export function connectStrava() {
  const n = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  S.stravaState = n;
  save();
  location.href =
    'https://www.strava.com/oauth/authorize?client_id=' +
    STRAVA_ID +
    '&response_type=code&approval_prompt=auto&scope=read,activity:read_all&redirect_uri=' +
    encodeURIComponent(REDIR()) +
    '&state=' +
    n;
}

export async function stravaReturn() {
  const q = new URLSearchParams(location.search),
    code = q.get('code'),
    state = q.get('state');
  if (code && state) {
    history.replaceState(null, '', REDIR() + (NS ? '?p=' + NS : ''));
    try {
      await fn({ action: 'connect', code, state });
      if (S.stravaState === state) await claimStrava();
      else
        ui.ov(
          `<div class="cd" style="background:var(--bg);color:var(--ink);text-align:center;padding:30px"><div><div style="font:700 30px var(--rd)">Strava conectado</div><p style="color:var(--ink2);font-size:17px">Vuelve a la app Brodi.</p></div></div>`,
        );
    } catch (e) {
      ui.toast('No se pudo conectar Strava');
    }
  } else if (q.get('error')) {
    history.replaceState(null, '', REDIR());
    ui.toast('Strava cancelado');
  } else if (S.stravaState && !S.strava) claimLoop();
}

async function claimStrava() {
  const a = await fn({ action: 'claim', state: S.stravaState });
  if (a && a.firstname) {
    S.strava = {
      first_name: a.firstname,
      last_name: a.lastname || '',
      id: a.id,
      city: a.city || '',
      country: a.country || '',
      avatar: a.avatar || null,
    };
    S.stravaState = null;
    S.profDirty = true;
    save();
    push();
    ui.toast('Strava conectado');
    await stravaRuns();
    ui.refresh();
    return true;
  }
  return false;
}

export function claimLoop() {
  if (claiming) return;
  claiming = true;
  let n = 0;
  const iv = setInterval(async () => {
    n++;
    if (!S.stravaState || S.strava || n > 80) {
      clearInterval(iv);
      claiming = false;
      return;
    }
    if (document.visibilityState !== 'visible') return;
    try {
      if (await claimStrava()) {
        clearInterval(iv);
        claiming = false;
      }
    } catch (e) {}
  }, 3000);
}

export async function stravaRuns() {
  if (!runtime.sb || !S.strava) return;
  try {
    const runs = await fn({ action: 'runs' });
    if (!Array.isArray(runs)) return;
    S.routes = runs
      .filter((x) => x.distance >= 3000 && x.polyline)
      .slice(0, 12)
      .map((x) => ({
        id: x.id,
        name: x.name,
        when: x.date ? fDay(Date.parse(x.date)) : '',
        dist: x.distance,
        pace: x.moving_time / (x.distance || 1),
        poly: x.polyline,
      }));
    S.pb = runs
      .filter((x) => x.workout_type === 1 && x.distance >= 9500)
      .slice(0, 6)
      .map((x) => ({
        m: x.distance,
        l: x.name,
        s: x.elapsed_time || x.moving_time,
        date: (x.date || '').slice(0, 10),
      }));
    save();
  } catch (e) {}
}

/** Actualiza nombre y foto desde Strava (una vez al día). Si la función del servidor aún no lo admite, no pasa nada. */
export async function refreshStravaProfile() {
  if (!S.strava || (S.strava.profAt && Date.now() - S.strava.profAt < 864e5)) return;
  try {
    const a = await fn({ action: 'profile' });
    if (a && a.id) {
      S.strava = { ...S.strava, first_name: a.firstname || S.strava.first_name, last_name: a.lastname || S.strava.last_name, avatar: a.avatar || null, profAt: Date.now() };
      save();
      ui.refresh();
    }
  } catch (e) {}
}
