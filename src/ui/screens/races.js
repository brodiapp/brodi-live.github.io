/**
 * Pantalla Carreras: buscador, catálogo e importación.
 */
import { $, esc } from '../../lib/dom.js';
import { MON, cap, fDay, fK, fKm, norm } from '../../lib/format.js';
import { VLC_ROW } from '../../data/valencia.js';
import { nextEdition, regionOf } from '../../domain/calendar.js';
import { runtime } from '../../state/runtime.js';
import { S, save } from '../../state/store.js';
import { RC, race } from '../../state/races.js';
import { running } from '../../services/recorder.js';
import { push } from '../../services/sync.js';
import { ensureRace, importGPX, searchRaces } from '../../services/catalog.js';
import { connectStrava, stravaRuns } from '../../services/strava.js';
import { I } from '../components/icons.js';
import { clearToast, toast } from '../components/overlay.js';
import { lt } from '../components/widgets.js';
import { rname } from '../present.js';
import { closeTrk, openCourse } from './tracker.js';
import { setTab } from '../app.js';

let searchT = null;

let searchRes = null;

let searchSeq = 0;

function catalogList() {
  const q = norm(S.q),
    seen = {},
    out = [];
  const add = (x) => {
    if (seen[x.id]) return;
    seen[x.id] = 1;
    out.push(x);
  };
  [VLC_ROW, ...S.catalog]
    .filter(
      (x) =>
        (S.kind === 'all' ||
          (S.kind === 'mine' ? x.mine || (x.id[0] === 'u' && race(x.id) && race(x.id).mine) : x.kind === S.kind)) &&
        (S.region === 'all' || regionOf(x.country) === S.region) &&
        (!q || q.split(' ').every((w) => norm(x.name + ' ' + (x.city || '') + ' ' + (x.country || '')).includes(w))),
    )
    .forEach(add);
  if (q && searchRes)
    searchRes
      .filter((x) => (S.kind === 'all' || x.kind === S.kind) && (S.region === 'all' || regionOf(x.country) === S.region))
      .forEach(add);
  return out;
}

export function renderCar() {
  $('#car').innerHTML =
    lt('Carreras', '') +
    `<label class="srch lg">${I.srch}<input id="q" placeholder="Buscar carrera o ciudad" value="${esc(S.q)}" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>
  <div class="chips" id="kchips">${[
    ['all', 'Todas'],
    ['marathon', 'Maratón'],
    ['half', 'Media'],
    ['10k', '10K'],
    ['ultra', 'Ultra'],
    ['mine', 'Mías'],
  ]
    .map(([k, t]) => `<button class="chip ${S.kind === k ? 'on' : ''}" data-act="kind" data-id="${k}">${t}</button>`)
    .join('')}</div>
  <div class="seg in" id="rchips" style="--i:${['all', 'es', 'eu', 'world'].indexOf(S.region)};--n:4">${[
    ['all', 'Todas'],
    ['es', 'España'],
    ['eu', 'Europa'],
    ['world', 'Mundo'],
  ]
    .map(([k, t]) => `<button class="${S.region === k ? 'on' : ''}" data-act="region" data-id="${k}">${t}</button>`)
    .join('')}</div>
  <div class="chips months" id="mstrip"></div>
  <div id="clist"></div>
  <div class="sec"><h2>Añadir la tuya</h2></div><div class="grp"><label class="row" style="cursor:pointer"><span class="ic">${I.up}</span><div class="tx"><b>Importar GPX</b><i>El archivo del recorrido</i></div>${I.chev}<input type="file" id="gpx" accept=".gpx,application/gpx+xml,application/xml,text/xml" hidden></label>
  <button class="row" data-act="stravaRoutes"><span class="ic sv">S</span><div class="tx"><b>Desde Strava</b><i>Usa una salida tuya como recorrido</i></div>${I.chev}</button><div id="sroutes"></div></div>
  <div class="foot">Lo que añades queda disponible para quien te siga.</div>`;
  $('#gpx').addEventListener('change', (e) => importGPX(e.target.files[0]));
  $('#q').addEventListener('input', (e) => {
    S.q = e.target.value;
    carList();
    clearTimeout(searchT);
    const my = ++searchSeq;
    if (norm(S.q).length >= 2 && runtime.sb)
      searchT = setTimeout(async () => {
        const res = await searchRaces(S.q);
        if (my === searchSeq) {
          searchRes = res;
          carList();
        }
      }, 220);
    else searchRes = null;
  });
  carList();
}

const DAY = 864e5;
const today = () => new Date().setHours(0, 0, 0, 0);
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WD = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const ymLabel = (ym, short) => {
  const [y, m] = ym.split('-').map(Number);
  return short ? MON[m - 1] + (y !== new Date().getFullYear() ? ' ' + String(y).slice(2) : '') : cap(MONTHS[m - 1]) + ' ' + y;
};
/** Cuándo es, en palabras: "Hoy", "Mañana", "En 12 días", "14 mar 2027" o "dic 2027 · por confirmar". */
export function whenText(x) {
  const e = nextEdition(x, today());
  if (!e) return '';
  if (!e.exact) return 'Fecha por confirmar';
  const n = Math.round((e.ts - today()) / DAY);
  return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : n > 1 && n <= 30 ? `En ${n} días` : fDay(e.ts);
}
/** Fila de una carrera: a la izquierda el día como en un calendario. */
export function raceRow(x) {
  const e = nextEdition(x, today()),
    d = e && new Date(e.ts),
    badge = e
      ? `<span class="cal${e.exact ? '' : ' q'}"><small>${MON[d.getMonth()]}</small><b class="num">${e.exact ? d.getDate() : '?'}</b></span>`
      : `<span class="cal q"><small>—</small><b>?</b></span>`,
    sub = [
      x.city,
      fKm(x.dist_m) + ' km',
      e
        ? e.exact
          ? (() => {
              const n = Math.round((e.ts - today()) / DAY);
              return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n > 1 && n <= 30 ? `en ${n} días` : WD[d.getDay()];
            })()
          : 'fecha por confirmar'
        : '',
    ];
  return `<button class="row race" data-act="pickRace" data-id="${esc(x.id)}">${badge}<div class="tx"><b>${esc(x.name)}</b><i>${sub.filter(Boolean).map(esc).join(' · ')}</i></div>${x.id === S.raceId ? I.ck : I.chev}</button>`;
}
/** Próximas carreras con fecha confirmada, de la más cercana a la más lejana. */
export function upcomingRaces(n = 6) {
  const t = today(),
    seen = {};
  return [VLC_ROW, ...S.catalog]
    .filter((x) => !seen[x.id] && (seen[x.id] = 1))
    .map((x) => [x, nextEdition(x, t)])
    .filter(([, e]) => e && e.exact)
    .sort((a, b) => a[1].ts - b[1].ts)
    .slice(0, n)
    .map(([x]) => x);
}

export function carList() {
  const el = $('#clist'),
    strip = $('#mstrip');
  if (!el) return;
  const L = catalogList(),
    t = today();
  if (!L.length) {
    if (strip) strip.innerHTML = '';
    el.innerHTML = `<div class="grp gap"><div class="empty"><b>Sin resultados</b>${S.q ? 'Prueba con otra palabra o importa el GPX abajo.' : runtime.online ? 'No hay carreras con estos filtros.' : 'Sin conexión con el catálogo.'}</div></div>`;
    return;
  }
  const withE = L.map((x) => [x, nextEdition(x, t)]),
    dated = withE.filter(([, e]) => e).sort((a, b) => a[1].ts - b[1].ts || (b[1].exact ? 1 : 0) - (a[1].exact ? 1 : 0)),
    undated = withE.filter(([, e]) => !e).map(([x]) => x);
  if (S.q) {
    if (strip) strip.innerHTML = '';
    el.innerHTML = `<div class="grp gap">${[...dated.map(([x]) => x), ...undated].slice(0, 120).map(raceRow).join('')}</div>`;
    return;
  }
  const months = [];
  for (const [x, e] of dated) {
    const g = months[months.length - 1];
    if (g && g.ym === e.ym) g.list.push(x);
    else months.push({ ym: e.ym, list: [x] });
  }
  if (strip)
    strip.innerHTML = months
      .map((g) => `<button class="chip" data-act="calJump" data-id="${g.ym}">${ymLabel(g.ym, true)} <span>${g.list.length}</span></button>`)
      .join('');
  el.innerHTML =
    months
      .map(
        (g) =>
          `<div class="sec mh" id="m-${g.ym}"><h2>${ymLabel(g.ym)}</h2><span>${g.list.length}</span></div><div class="grp">${g.list.map(raceRow).join('')}</div>`,
      )
      .join('') +
    (undated.length ? `<div class="sec mh"><h2>Sin fecha</h2><span>${undated.length}</span></div><div class="grp">${undated.map(raceRow).join('')}</div>` : '');
}

export async function pickRace(id) {
  if (!race(id)) {
    toast('Cargando recorrido…', 8000);
    const r = await ensureRace(id);
    clearToast();
    if (!r) return toast('No se pudo cargar el recorrido');
  }
  openCourse(id);
}

export function chooseRace(id) {
  if (running()) return toast('Termina antes la carrera en curso');
  S.raceId = id;
  S.recent = [id, ...S.recent.filter((x) => x !== id)].slice(0, 8);
  save();
  push();
  closeTrk();
  setTab('hoy');
  toast(rname(id) + ' es tu carrera');
}

export async function stravaRoutes() {
  if (!S.strava) return connectStrava();
  const box = $('#sroutes');
  if (box) box.innerHTML = '<div class="foot in">Cargando…</div>';
  await stravaRuns();
  const b2 = $('#sroutes');
  if (!b2) return;
  b2.innerHTML = S.routes.length
    ? S.routes
        .map(
          (a) =>
            `<button class="row sub" data-act="useAct" data-id="${esc(a.id)}"><div class="tx"><b>${esc(a.name)}</b><i class="num">${esc(a.when)} · ${fK(a.dist, 1)} km</i></div><span class="pill">Usar</span></button>`,
        )
        .join('')
    : '<div class="foot in">No hay salidas con mapa</div>';
}
