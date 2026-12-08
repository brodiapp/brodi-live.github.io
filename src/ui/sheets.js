/**
 * Hojas: compartir, objetivo y empezar.
 */
import { $, esc } from '../lib/dom.js';
import { fCode, fP, fT } from '../lib/format.js';
import { predict } from '../domain/runner.js';
import { S } from '../state/store.js';
import { race } from '../state/races.js';
import { running } from '../services/recorder.js';
import { pendingReqs } from '../services/social.js';
import { I } from './components/icons.js';
import { lsheet, sheet } from './components/overlay.js';
import { av } from './components/widgets.js';
import { STRAT, VIS } from './present.js';
import { openRunner } from './screens/tracker.js';

export function shareSheet() {
  const P = pendingReqs();
  lsheet(
    'share',
    'Compartir',
    `<div class="sec first"><h2>Quién te ve</h2></div><div class="grp">${Object.keys(VIS)
      .map(
        (k) =>
          `<button class="row" data-act="vis" data-id="${k}"><span class="ic">${VIS[k][1]}</span><div class="tx"><b>${VIS[k][0]}</b><i>${VIS[k][2]}</i></div>${S.vis === k ? I.ck : ''}</button>`,
      )
      .join('')}</div>
  <div class="sec"><h2>Tu enlace</h2></div><div class="code"><small>${S.vis === 'friends' ? 'Quien lo abra te pide permiso' : 'Quien lo abra te ve al momento'}</small><b class="num">${fCode(S.code)}</b><div class="ha"><button class="btn or" data-act="copyLink">${I.share}Copiar enlace</button><button class="btn" data-act="copyCode">Código</button></div></div>
  ${P.length ? `<div class="sec"><h2>Te piden permiso</h2><span>${P.length}</span></div><div class="grp">${P.map((q) => `<div class="row">${av(q.alias)}<div class="tx"><b>${esc(q.alias)}</b><i>${q.strava ? 'Con Strava' : 'Sin Strava'}</i></div><button class="btn sm" data-act="deny" data-id="${esc(q.id)}" aria-label="Rechazar">✕</button><button class="btn sm or" data-act="accept" data-id="${esc(q.id)}">Aceptar</button></div>`).join('')}</div>` : ''}
  ${S.friends.length ? `<div class="sec"><h2>Amigos</h2><span>${S.friends.length}</span></div><div class="grp">${S.friends.map((f) => `<div class="row">${av(f.alias)}<div class="tx"><b>${esc(f.alias)}</b></div><button class="btn sm" data-act="unfriend" data-id="${esc(f.id)}">Quitar</button></div>`).join('')}</div>` : ''}
  <div class="sec"><h2>Opciones</h2></div><div class="grp"><button class="row" data-act="tHide"><div class="tx"><b>Ocultarme tras la meta</b><i>A los 30 minutos</i></div><span class="tog ${S.hideAfter ? 'on' : ''}"></span></button><button class="row" data-act="newCode"><div class="tx"><b>Cambiar el código</b><i>El enlace anterior deja de servir</i></div></button></div>`,
  );
}

/** "h:mm:ss" a partir de los dígitos tecleados: 25959 → 2:59:59. */
export function fmtDigits(d) {
  d = String(d).replace(/\D/g, '').replace(/^0+/, '').slice(0, 6);
  if (!d) return '';
  const s = d.slice(-2),
    m = d.slice(-4, -2),
    h = d.slice(0, -4);
  return h ? `${h}:${m.padStart(2, '0')}:${s.padStart(2, '0')}` : m ? `${m}:${s.padStart(2, '0')}` : s;
}
/** Segundos a partir de "h:mm:ss" o "mm:ss". null si no es válido. */
export function parseTime(v) {
  const p = String(v).split(':').map(Number);
  if (p.some((x) => !Number.isFinite(x))) return null;
  const [h, m, s] = p.length === 3 ? p : p.length === 2 ? [0, ...p] : [0, 0, p[0]];
  if (m > 59 || s > 59) return null;
  return h * 3600 + m * 60 + s;
}

/** Hoja de la liebre: tiempo exacto y forma de repartirlo. */
export function goalSheet(raceId = S.raceId) {
  const r = race(raceId);
  if (!r) return;
  const g = S.goals[r.id] || 0,
    pr = r.kind === 'marathon' ? predict(S.pb) : null;
  lsheet(
    'goal',
    'Liebre',
    `<div class="hare-s">
    <div class="hi">${I.rabbit}<p>Escribe el tiempo que quieres hacer en <b>${esc(r.name)}</b>. Una liebre correrá en el mapa a ese ritmo para que veas si vas por delante o por detrás.</p></div>
    <label class="tin"><input id="gtime" inputmode="numeric" autocomplete="off" placeholder="h:mm:ss" value="${g ? fT(g) : ''}" data-id="${esc(r.id)}" data-len="${r.len}"></label>
    <div class="gp num" id="gpace">${g ? fP(g / r.len) + ' min/km' : 'Escribe solo números: 25959 → 2:59:59'}</div>
    <div class="grp gap"><div class="row"><div class="tx"><b>Reparto</b><i>${S.strat === 'neg' ? 'Segunda mitad más rápida' : 'El mismo ritmo todo el recorrido'}</i></div><div class="mini-seg two">${Object.keys(STRAT)
      .map((k) => `<button class="${S.strat === k ? 'on' : ''}" data-act="strat" data-id="${k}">${STRAT[k]}</button>`)
      .join('')}</div></div>
    ${pr ? `<button class="row" data-act="usePred"><div class="tx"><b>Según tus marcas: ${fT(pr.lo)}–${fT(pr.hi)}</b><i>Calculado con tus carreras de Strava</i></div><span class="pill">Usar</span></button>` : ''}</div>
    <div class="ha">${g ? '<button class="btn" data-act="goalOff">Quitar liebre</button>' : ''}<button class="btn or" id="gsave" data-act="goalSave" ${g ? '' : 'disabled'}>Guardar</button></div>
  </div>`,
  );
  const inp = $('#gtime');
  inp.addEventListener('input', () => {
    const v = fmtDigits(inp.value),
      t = parseTime(v);
    inp.value = v;
    const ok = t != null && t >= 120;
    $('#gpace').textContent = ok ? fP(t / r.len) + ' min/km' : 'Escribe solo números: 25959 → 2:59:59';
    $('#gsave').disabled = !ok;
  });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !$('#gsave').disabled) $('#gsave').click();
  });
  if (!g) setTimeout(() => inp.focus(), 250);
}

export function startSheet() {
  if (running()) return openRunner('me');
  const r = race(S.raceId);
  sheet(
    'Empezar',
    '',
    r
      ? [
          { t: r.name, act: 'go', id: 'race', ic: I.flag },
          { t: 'Correr libre', act: 'go', id: 'free', ic: I.free },
          { t: 'Prueba simulada', act: 'go', id: 'sim', ic: I.play },
        ]
      : [
          { t: 'Correr libre', act: 'go', id: 'free', ic: I.free },
          { t: 'Elegir una carrera', act: 'tab', id: 'car', ic: I.flag },
        ],
  );
}
