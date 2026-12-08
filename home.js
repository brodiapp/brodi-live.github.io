/**
 * Pantalla Inicio.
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

function heroBody() {
  const m = meNow(),
    r = race(m && !m.done ? m.raceId : S.raceId) || race('vlc');
  if (m && !m.done) {
    const pj = proj(m, r),
      l = lastP(m);
    return `<h3>${esc(r.name)}</h3><div class="mt">${esc(statusOf(m))}</div>
    <div class="kp"><div><b>${fK(l.d, l.d < 100000 ? 2 : 1)}</b>km</div><div><b>${m.pre ? '0:00' : fT(nowOf(m))}</b>tiempo</div><div><b>${fP(paceNow(m) || pj.p)}</b>min/km</div></div>
    <div class="ha one"><button class="btn or" data-act="open" data-id="me">${I.run}Abrir carrera</button></div>`;
  }
  const g = goalFor(r.id),
    days = r.day != null ? Math.round((r.day - new Date().setHours(0, 0, 0, 0)) / 864e5) : null,
    w = wave(r, g);
  const cd =
    days == null
      ? null
      : days > 1
        ? [days, 'días']
        : days === 1
          ? ['Mañana', w ? w[1] : '']
          : days === 0
            ? ['Hoy', w ? w[1] : '']
            : null;
  return `<h3>${esc(r.name)}</h3><div class="mt">${[r.city, r.day != null && days >= 0 ? fDay(r.day) : '', fK(r.len, r.len % 1000 ? 1 : 0) + ' km'].filter(Boolean).map(esc).join(' · ')}</div>
  <div class="kp">${cd ? `<div><b>${cd[0]}</b>${cd[1] || '&nbsp;'}</div>` : ''}<div><b>${fT(g)}</b>objetivo</div><div><b>${fP(g / r.len)}</b>min/km</div></div>
  <div class="ha"><button class="btn or" data-act="start">${I.run}Empezar</button><button class="btn" data-act="course">Recorrido</button></div>`;
}

export function renderHoy() {
  const d = new Date(),
    m = S.me;
  $('#hoy').innerHTML =
    lt(
      'Brodi',
      `${cap(DAYS[d.getDay()])}, ${d.getDate()} ${MON[d.getMonth()]}`,
      `<button class="av" data-act="tab" data-t="per" aria-label="Perfil">${esc(ini(myName()))}</button>`,
    ) +
    `<div class="hero"><div class="mp" id="hmap"></div><div class="bd" id="hbody">${heroBody()}</div></div>
    ${m && m.done ? `<div class="grp gap"><button class="row" data-act="open" data-id="me"><span class="ic">${I.flag}</span><div class="tx"><b>${esc(rname(m.raceId))} · ${fT(lastP(m).t)}</b><i>Tu última carrera · ver resumen</i></div>${I.chev}</button></div>` : ''}
    <div class="grp gap">
     <button class="row" data-act="tab" data-t="car"><span class="ic">${I.swap}</span><div class="tx"><b>Cambiar de carrera</b><i>Maratones, medias, 10K y ultras</i></div>${I.chev}</button>
     <button class="row" data-act="goal"><span class="ic">${I.target}</span><div class="tx"><b>Objetivo ${fT(goalFor(S.raceId))}</b><i>Ritmo ${STRAT[S.strat].toLowerCase()}</i></div>${I.chev}</button>
     <button class="row" data-act="share"><span class="ic">${VIS[S.vis][1]}</span><div class="tx"><b>${S.live ? 'Te ve: ' + VIS[S.vis][0].toLowerCase() : 'No compartes'}</b><i class="num">Código ${fCode(S.code)}</i></div><span id="reqpill">${pendingReqs().length ? `<span class="pill live plain">${pendingReqs().length}</span>` : ''}</span>${I.chev}</button>
    </div>
    <div class="sec"><h2>En vivo</h2><span id="livecount"></span></div><div id="rail"></div>`;
  if (views.heroMap) {
    views.heroMap.destroy();
    views.heroMap = null;
  }
  if (!DESK) {
    views.heroMap = mkMap($('#hmap'), { static: true, pad: [18, 18, 46, 18] });
  }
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
        return `<button class="fc" data-act="open" data-id="${esc(rn.id)}"><div class="top">${av(rn.name)}${r.len ? ringSVG(l.d / r.len, 40, 4, rn.done ? 'var(--route)' : 'var(--acc)') : pillOf(rn)}</div><b>${esc(rn.name)}</b><i>${esc(subOf(rn, r, pj))}</i><div class="pj num">${rn.pre ? '—' : r.len ? fT(pj.fin) : fK(l.d) + ' km'}</div><i>${esc(rn.free ? 'modo libre' : rn.done ? r.name : 'meta estimada')}</i></button>`;
      }).join('')}</div>`
    : `<div class="grp"><button class="row" data-act="tab" data-t="vivo"><span class="ic">${I.ppl}</span><div class="tx"><b>Seguir a alguien</b><i>Con su código o enlace</i></div>${I.chev}</button></div>`;
  $('#livecount').textContent = L.length || '';
  const rp = $('#reqpill');
  if (rp) rp.innerHTML = pendingReqs().length ? `<span class="pill live plain">${pendingReqs().length}</span>` : '';
}
