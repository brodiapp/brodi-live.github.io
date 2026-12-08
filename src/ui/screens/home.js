/**
 * Pantalla Inicio.
 *
 * Orden: lo que estás haciendo (carrera en curso) → tu próxima carrera o salir a correr →
 * amigos en directo → próximas carreras del catálogo → con quién compartes.
 */
import { $, esc } from '../../lib/dom.js';
import { DAYS, MON, cap, fCode, fDay, fK, fP, fT, ini } from '../../lib/format.js';
import { wave } from '../../domain/course.js';
import { lastP, nowOf, paceNow, proj } from '../../domain/runner.js';
import { S, myName } from '../../state/store.js';
import { FREE, goalFor, race } from '../../state/races.js';
import { meNow, runners } from '../../state/selectors.js';
import { pendingReqs } from '../../services/social.js';
import { DESK } from '../env.js';
import { I } from '../components/icons.js';
import { av, lt, ringSVG } from '../components/widgets.js';
import { STRAT, VIS, pillOf, rankList, rname, statusOf, subOf } from '../present.js';
import { mkMap, views } from '../views.js';
import { raceRow, upcomingRaces } from './races.js';

/** Tarjeta principal: tu carrera en curso, tu próxima carrera o salir a correr. */
function heroBody() {
  const m = meNow();
  if (m && !m.done) {
    const r = race(m.raceId) || FREE,
      pj = proj(m, r),
      l = lastP(m);
    return `<h3>${esc(r.name)}</h3><div class="mt">${esc(statusOf(m))}</div>
    <div class="kp"><div><b>${fK(l.d, l.d < 100000 ? 2 : 1)}</b>km</div><div><b>${m.pre ? '0:00' : fT(nowOf(m))}</b>tiempo</div><div><b>${fP(paceNow(m) || pj.p)}</b>min/km</div></div>
    <div class="ha one"><button class="btn or" data-act="open" data-id="me">${I.run}Abrir</button></div>`;
  }
  const r = race(S.raceId);
  if (!r)
    return `<h3>Sal a correr</h3><div class="mt">Graba tu ruta y que tus amigos te sigan en directo.</div>
    <div class="ha"><button class="btn or" data-act="go" data-id="free">${I.run}Correr ahora</button><button class="btn" data-act="tab" data-t="car">Elegir carrera</button></div>`;
  const g = goalFor(r.id),
    days = r.day != null ? Math.round((r.day - new Date().setHours(0, 0, 0, 0)) / 864e5) : null,
    w = wave(r, g),
    cd = days == null || days < 0 ? null : days > 1 ? [days, 'días'] : [days ? 'Mañana' : 'Hoy', w ? 'salida ' + w[1] : ''];
  return `<h3>${esc(r.name)}</h3><div class="mt">${[r.city, r.day != null && days >= 0 ? fDay(r.day) : '', fK(r.len, r.len % 1000 ? 1 : 0) + ' km'].filter(Boolean).map(esc).join(' · ')}</div>
  <div class="kp">${cd ? `<div><b>${cd[0]}</b>${cd[1] || '&nbsp;'}</div>` : ''}<div><b>${fT(g)}</b>objetivo</div><div><b>${fP(g / r.len)}</b>min/km</div></div>
  <div class="ha"><button class="btn or" data-act="start">${I.run}Empezar</button><button class="btn" data-act="course">Recorrido</button></div>`;
}

export function renderHoy() {
  const d = new Date(),
    m = S.me,
    r = race(S.raceId),
    running = m && !m.done,
    withMap = !DESK && (running ? !!(race(m.raceId) || {}).pts || m.raceId === 'free' : !!(r && r.pts)),
    up = upcomingRaces(5).filter((x) => x.id !== S.raceId);
  $('#hoy').innerHTML =
    lt(
      'Brodi',
      `${cap(DAYS[d.getDay()])}, ${d.getDate()} ${MON[d.getMonth()]}`,
      `<button class="av" data-act="tab" data-t="per" aria-label="Perfil">${esc(ini(myName()))}</button>`,
    ) +
    `<div class="hero${withMap ? '' : ' plain'}">${withMap ? '<div class="mp" id="hmap"></div>' : ''}<div class="bd" id="hbody">${heroBody()}</div></div>
    ${
      r && !running
        ? `<div class="grp gap">
      <button class="row" data-act="goal"><span class="ic">${I.target}</span><div class="tx"><b>Objetivo ${fT(goalFor(S.raceId))}</b><i>Ritmo ${STRAT[S.strat].toLowerCase()}</i></div>${I.chev}</button>
      <button class="row" data-act="go" data-id="free"><span class="ic">${I.free}</span><div class="tx"><b>Correr libre</b><i>Sin recorrido: tu ruta, ritmos y vueltas</i></div>${I.chev}</button>
      <button class="row" data-act="tab" data-t="car"><span class="ic">${I.swap}</span><div class="tx"><b>Cambiar de carrera</b><i>Maratones, medias, 10K y ultras</i></div>${I.chev}</button>
    </div>`
        : ''
    }
    ${m && m.done ? `<div class="grp gap"><button class="row" data-act="open" data-id="me"><span class="ic">${I.flag}</span><div class="tx"><b>${esc(rname(m.raceId))} · ${fT(lastP(m).t)}</b><i>Tu última salida · ver resumen</i></div>${I.chev}</button></div>` : ''}
    <div class="sec"><h2>Amigos en directo</h2><span id="livecount"></span></div><div id="rail"></div>
    ${up.length ? `<div class="sec"><h2>Próximas carreras</h2><button class="sa" data-act="tab" data-t="car">Ver todas</button></div><div class="grp">${up.map(raceRow).join('')}</div>` : ''}
    <div class="sec"><h2>Compartir</h2></div>
    <div class="grp"><button class="row" data-act="share"><span class="ic">${VIS[S.vis][1]}</span><div class="tx"><b>${S.live ? 'Te ven: ' + VIS[S.vis][0].toLowerCase() : 'No compartes tu posición'}</b><i class="num">Tu código ${fCode(S.code)}</i></div><span id="reqpill">${pendingReqs().length ? `<span class="pill live plain">${pendingReqs().length}</span>` : ''}</span>${I.chev}</button></div>`;
  if (views.heroMap) {
    views.heroMap.destroy();
    views.heroMap = null;
  }
  if (withMap) views.heroMap = mkMap($('#hmap'), { static: true, pad: [18, 18, 46, 18] });
  tickHoy();
}

export function tickHoy() {
  const hb = $('#hbody');
  if (!hb) return;
  const m = meNow();
  if (m && !m.done) hb.innerHTML = heroBody();
  if (views.heroMap) {
    const r = race(m && !m.done ? m.raceId : S.raceId);
    views.heroMap.setRace(r && r.pts ? r : null);
    views.heroMap.update(m && !m.done ? [m] : [], 'me');
  }
  const L = rankList(runners().filter((x) => !x.me)),
    el = $('#rail');
  el.innerHTML = L.length
    ? `<div class="rail">${L.map((rn) => {
        const r = race(rn.raceId) || FREE,
          pj = proj(rn, r),
          l = lastP(rn);
        return `<button class="fc" data-act="open" data-id="${esc(rn.id)}"><div class="top">${av(rn.name)}${r.len ? ringSVG(l.d / r.len, 40, 4, rn.done ? 'var(--route)' : 'var(--acc)') : pillOf(rn)}</div><b>${esc(rn.name)}</b><i>${esc(subOf(rn, r, pj))}</i><div class="pj num">${rn.pre ? '—' : r.len ? fT(pj.fin) : fK(l.d) + ' km'}</div><i>${esc(rn.free ? 'corriendo libre' : rn.done ? r.name : 'meta estimada')}</i></button>`;
      }).join('')}</div>`
    : `<div class="grp"><button class="row" data-act="tab" data-t="vivo"><span class="ic">${I.ppl}</span><div class="tx"><b>Seguir a alguien</b><i>Con su código o su enlace</i></div>${I.chev}</button></div>`;
  $('#livecount').textContent = L.length || '';
  const rp = $('#reqpill');
  if (rp) rp.innerHTML = pendingReqs().length ? `<span class="pill live plain">${pendingReqs().length}</span>` : '';
}
