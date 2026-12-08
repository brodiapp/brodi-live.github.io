/**
 * Textos de presentación de un corredor: estado, subtítulo, orden de clasificación.
 */
import { runtime } from '../state/runtime.js';
import { LINK } from '../config.js';
import { fC, fDist, fK, fP, fT, fWhen } from '../lib/format.js';
import { lastP, nowOf, paceNow, timeAt } from '../domain/runner.js';
import { S } from '../state/store.js';
import { catRow, race } from '../state/races.js';
import { runners } from '../state/selectors.js';
import { I } from './components/icons.js';

export const VIS = {
  friends: ['Amigos', I.ppl, 'Solo quien tú apruebes'],
  link: ['Con enlace', I.link, 'Quien tenga tu enlace o código'],
  public: ['Pública', I.globe, 'Cualquiera que mire esta carrera'],
};

export const visTag = (v) => (VIS[v] ? `<span class="tag">${VIS[v][1]}</span>` : '');

export const shareURL = () => LINK + '#seguir-' + S.code;

export const STRAT = { even: 'Constante', neg: 'Negativa' };

export const clockAt = (rn, t) => rn.start + (t * 1000) / (rn.speed || 1);

export const rname = (id) => (id === 'free' ? 'Modo libre' : (race(id) || catRow(id) || {}).name || 'Carrera');

/** Estado del GPS en palabras: precisión y si está tardando en llegar. */
export function gpsText() {
  const f = runtime.lastFix;
  if (!f) return 'Buscando señal GPS…';
  const age = (Date.now() - f.ts) / 1000, acc = Math.round(f.acc || 0);
  if (age > 20) return 'Sin señal GPS desde hace ' + fT(age);
  return acc <= 15 ? `GPS bueno · ±${acc} m` : acc <= 35 ? `GPS regular · ±${acc} m` : `GPS débil · ±${acc} m · mejor al aire libre`;
}

export function statusOf(rn) {
  if (rn.pre)
    return rn.me
      ? S.me.dStart != null
        ? `En el cajón · a ${fDist(S.me.dStart)} de la salida`
        : 'En el cajón'
      : 'Aún no ha salido';
  if (rn.done && rn.end) return fWhen(rn.end);
  if (rn.done) return rn.dnf ? 'Parado en el km ' + fK(lastP(rn).d) : rn.free ? 'Terminado' : 'En meta';
  if (rn.pausedAt) return 'En pausa desde las ' + fC(rn.pausedAt);
  if (rn.me && rn.off > 0) return 'Fuera del recorrido · ' + fDist(rn.off);
  if (rn.me && !rn.sim && !rn.done) return gpsText();
  const age = (nowOf(rn) - lastP(rn).t) / (rn.speed || 1);
  if (!rn.me && (rn.stale || age > 150)) return 'Sin señal hace ' + fT(age);
  return rn.me ? 'Prueba simulada' : 'Hace ' + fT(age);
}

/** ¿Hace más de 90 s del último dato de alguien a quien sigues? */
export const isStale = (rn) =>
  !rn.me && !rn.done && !rn.pre && !rn.pausedAt && (rn.stale || (nowOf(rn) - lastP(rn).t) / (rn.speed || 1) > 90);

export const pillOf = (rn) =>
  rn.done
    ? `<span class="pill">${rn.dnf ? 'Parado' : rn.free ? 'Fin' : 'Meta'}</span>`
    : rn.pausedAt
      ? '<span class="pill">En pausa</span>'
      : rn.sim
        ? '<span class="pill live">Prueba</span>'
        : rn.pre
          ? '<span class="pill">Salida</span>'
          : isStale(rn)
            ? '<span class="pill">Sin señal</span>'
            : '<span class="pill live">En vivo</span>';

export function subOf(rn, r, pj) {
  const l = lastP(rn);
  if (rn.pre) return 'Aún no ha salido';
  if (rn.done) return (rn.dnf || rn.free ? fK(l.d) + ' km' : 'Meta') + ' · ' + fT(l.t);
  return `Km ${fK(l.d)} · ${fP(paceNow(rn) || pj.p)} /km`;
}

export const rankList = (list) =>
  list.slice().sort((a, b) => {
    const la = lastP(a),
      lb = lastP(b);
    if (a.done && !a.dnf && b.done && !b.dnf && !a.free) return la.t - lb.t;
    return lb.d - la.d || la.t - lb.t;
  });

/** ¿Es alguien a quien sigues (amigo o por código)? Tú cuentas como amigo. */
export const isFriend = (rn) => rn.me || rn.mine;

/** Corredores agrupados por carrera. `scope`: 'friends' (tus amigos y tú) o 'all' (todos los visibles). */
export function groups(scope = S.vscope) {
  const g = {};
  for (const rn of runners()) if (scope !== 'friends' || isFriend(rn)) (g[rn.raceId] = g[rn.raceId] || []).push(rn);
  return g;
}

export function gapTo(lead, rn) {
  if (lead === rn || lead.free) return '';
  const l = lastP(rn),
    t = timeAt(lead, l.d);
  return t == null || l.t - t < 1 ? '' : '+' + fT(l.t - t);
}

