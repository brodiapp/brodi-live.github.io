/**
 * Pantalla Carreras: buscador, catálogo e importación.
 */
import { $, esc } from '../../lib/dom.js';
import { fDay, fK, fKm, norm } from '../../lib/format.js';
import { VLC_ROW } from '../../data/valencia.js';
import { KIND } from '../../domain/course.js';
import { runtime } from '../../state/runtime.js';
import { S, save } from '../../state/store.js';
import { RC, race } from '../../state/races.js';
import { running } from '../../services/recorder.js';
import { push } from '../../services/sync.js';
import { ensureRace, importGPX, searchRaces } from '../../services/catalog.js';
import { connectStrava, stravaRuns } from '../../services/strava.js';
import { I } from '../components/icons.js';
import { clearToast, toast } from '../components/overlay.js';
import { lt, thumbSVG } from '../components/widgets.js';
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
        (!q || q.split(' ').every((w) => norm(x.name + ' ' + (x.city || '') + ' ' + (x.country || '')).includes(w))),
    )
    .forEach(add);
  if (q && searchRes) searchRes.filter((x) => S.kind === 'all' || x.kind === S.kind).forEach(add);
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

export function carList() {
  const el = $('#clist');
  if (!el) return;
  const L = catalogList();
  el.innerHTML = `<div class="grp">${
    L.slice(0, 80)
      .map((x) => {
        const r = RC[x.id],
          d = x.date ? new Date(x.date + 'T00:00').getTime() : null;
        return `<button class="row" data-act="pickRace" data-id="${esc(x.id)}"><span class="thumb">${r ? thumbSVG(r) : `<em>${esc(KIND[x.kind] || '')}</em>`}</span><div class="tx"><b>${esc(x.name)}</b><i>${[x.city, d ? fDay(d) : '', fKm(x.dist_m) + ' km'].filter(Boolean).map(esc).join(' · ')}</i></div>${x.id === S.raceId ? I.ck : I.chev}</button>`;
      })
      .join('') ||
    `<div class="empty"><b>Sin resultados</b>${S.q ? 'Prueba con otra palabra o importa el GPX abajo.' : runtime.online ? 'Aún no hay carreras de este tipo.' : 'Sin conexión con el catálogo.'}</div>`
  }</div>`;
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
