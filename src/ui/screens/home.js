/**
 * Pantalla Inicio: saludo, salir a correr, tu carrera, amigos en directo y feed de actividad (tuya y de amigos).
 */
import { $, esc } from '../../lib/dom.js';
import { DAYS, MON, cap, fDay, fK, fP, fT, fWhen } from '../../lib/format.js';
import { decPoly } from '../../lib/polyline.js';
import { wave } from '../../domain/course.js';
import { lastP, nowOf, paceNow, proj } from '../../domain/runner.js';
import { S, myName, myShort } from '../../state/store.js';
import { runtime } from '../../state/runtime.js';
import { FREE, goalFor, race } from '../../state/races.js';
import { history } from '../../state/history.js';
import { eidOf, meNow, runners } from '../../state/selectors.js';
import { pendingReqs } from '../../services/social.js';
import { DESK } from '../env.js';
import { I } from '../components/icons.js';
import { av, ringSVG, thumbSVG, trackSVG } from '../components/widgets.js';
import { pillOf, rankList, statusOf, subOf } from '../present.js';
import { mkMap, views } from '../views.js';
import { raceRow, upcomingRaces } from './races.js';
import { hareBtn } from './tracker.js';

const myAvatar = () => (S.strava && S.strava.avatar) || null;

/** Tarjeta principal: carrera en curso, tu próxima carrera o salir a correr. */
/** Las cifras de la tarjeta de tu salida (lo único que cambia cada segundo). */
function heroStats(m) {
  const r = race(m.raceId) || FREE,
    pj = proj(m, r),
    l = lastP(m);
  return `<div><b>${fK(l.d, l.d < 100000 ? 2 : 1)}</b>km</div><div><b>${m.pre ? '0:00' : fT(nowOf(m))}</b>tiempo</div><div><b>${fP(m.pausedAt ? 0 : paceNow(m) || (r.len ? pj.p : 0))}</b>min/km</div>`;
}

function heroBody() {
  const m = meNow();
  if (m && !m.done) {
    const r = race(m.raceId) || FREE;
    return `<div class="hk" id="hpill">${pillOf(m)}<span>${esc(r.free ? 'Salida libre' : r.name)}</span></div>
    <div class="kp" id="hstat">${heroStats(m)}</div>
    <div class="ha one"><button class="btn or" data-act="open" data-id="me">${I.run}Volver a tu carrera</button></div>`;
  }
  return `<h3>¿Salimos?</h3>
  <div class="ha one"><button class="btn or big" data-act="fab">${I.run}Correr</button></div>`;
}

/** Tu carrera elegida, en pequeño: cuenta atrás y liebre. */
function raceCard() {
  const r = race(S.raceId),
    m = S.me;
  if (!r || (m && !m.done)) return '';
  const g = goalFor(r.id),
    days = r.day != null ? Math.round((r.day - new Date().setHours(0, 0, 0, 0)) / 864e5) : null,
    w = wave(r, g),
    when = days == null || days < 0 ? '' : days > 1 ? `Faltan ${days} días` : days === 1 ? 'Mañana' : 'Hoy' + (w ? ' · salida ' + w[1] : '');
  return `<div class="sec"><h2>Tu carrera</h2><button class="sa" data-act="tab" data-t="car">Cambiar</button></div>
  <div class="rc"><button class="rch" data-act="course">${r.pts ? `<span class="thumb">${thumbSVG(r)}</span>` : ''}<div class="tx"><b>${esc(r.name)}</b><i>${[when, r.day != null ? fDay(r.day) : '', fK(r.len, r.len % 1000 ? 1 : 0) + ' km'].filter(Boolean).map(esc).join(' · ')}</i></div>${I.chev}</button>
  <div class="rcf">${hareBtn(r)}<button class="btn sm or" data-act="start">Empezar</button></div></div>`;
}

/** Feed: tus actividades y las de quien sigues, la más reciente primero. */
function feedItems() {
  const mine = history().map((h) => ({
      key: 'h:' + h.run,
      act: 'open',
      id: 'h:' + h.run,
      name: myShort() === 'Tú' ? 'Tú' : myName(),
      avatar: myAvatar(),
      at: h.end,
      raceId: h.raceId,
      d: h.d,
      t: h.raceId === 'free' ? h.mv || h.t : h.t,
      dnf: h.dnf,
      pts: h.pings.filter((p) => p.la != null).map((p) => [p.la, p.lo]),
      eid: eidOf({ hist: true, id: 'h:' + h.run, raceId: h.raceId }),
      mine: true,
    })),
    theirs = runtime.feed
      .filter((f) => f.sum)
      .map((f) => ({
        key: 'e:' + f.eid,
        act: 'openFeed',
        id: f.eid,
        rid: f.rid,
        name: f.name,
        avatar: f.avatar,
        at: f.at,
        raceId: f.raceId,
        d: f.sum.d,
        t: f.free ? f.sum.mv || f.sum.t : f.sum.t,
        dnf: f.sum.dnf,
        pts: f.sum.tr ? decPoly(f.sum.tr) : [],
        eid: f.eid,
        pk: f.pk,
      }));
  return [...mine, ...theirs].sort((a, b) => b.at - a.at).slice(0, 20);
}

function feedCard(x) {
  const r = x.raceId === 'free' ? null : race(x.raceId),
    map = x.pts.length > 1 ? trackSVG(x.pts, 320, 150) : r && r.pts ? `<span class="crs">${thumbSVG(r)}</span>` : '';
  const c = runtime.cheers[x.eid] || { n: 0, mine: false };
  return `<div class="fdw"><button class="fd" data-act="${x.act}" data-id="${esc(x.id)}"${x.rid ? ` data-rid="${esc(x.rid)}"` : ''}>
    <div class="fdh">${av(x.name, '', false, x.avatar)}<div class="tx"><b>${esc(x.name)}</b><i>${esc(fWhen(x.at))}</i></div></div>
    <div class="fdt">${esc(r ? r.name : 'Salida a correr')}${x.dnf && r ? ' · parada antes de meta' : ''}</div>
    <div class="fds"><div><i>Distancia</i><b class="num">${fK(x.d, 2)} km</b></div><div><i>${r ? 'Tiempo' : 'En movimiento'}</i><b class="num">${fT(x.t)}</b></div><div><i>Ritmo</i><b class="num">${x.d > 50 ? fP(x.t / x.d) : '–:––'} /km</b></div></div>
    ${map ? `<div class="fdm">${map}</div>` : ''}
  </button>${
    x.mine
      ? c.n
        ? `<div class="fdf"><span class="chs num">${I.cheer}${c.n}</span></div>`
        : ''
      : x.eid && x.pk
        ? `<div class="fdf"><button class="chb${c.mine ? ' mine' : ''}" data-act="feedCheer" data-id="${esc(x.eid)}" data-pk="${esc(x.pk)}" aria-label="Dar ánimos">${I.cheer}<span class="num">${c.n || ''}</span></button></div>`
        : ''
  }</div>`;
}

export function renderHoy() {
  const d = new Date(),
    m = S.me,
    running = m && !m.done,
    withMap = !DESK && running && (!!(race(m.raceId) || {}).pts || m.raceId === 'free'),
    nm = myShort(),
    up = upcomingRaces(3).filter((x) => x.id !== S.raceId),
    feed = feedItems();
  $('#hoy').innerHTML =
    `<div class="lt hello"><div><small>${cap(DAYS[d.getDay()])}, ${d.getDate()} de ${MON[d.getMonth()]}</small><h1>${nm === 'Tú' ? 'Hola' : 'Hola, ' + esc(nm)}</h1></div><button class="avb" data-act="tab" data-t="per" aria-label="Perfil">${av(myName(), '', false, myAvatar())}${pendingReqs().length ? '<em></em>' : ''}</button></div>` +
    `<div class="hero${withMap ? '' : ' plain'}${running ? ' run" data-act="open" data-id="me' : ''}">${withMap ? '<div class="mp" id="hmap" data-act="open" data-id="me" role="button" aria-label="Abrir tu carrera"></div>' : ''}<div class="bd" id="hbody">${heroBody()}</div></div>
    ${raceCard()}
    <div id="livewrap"><div class="sec"><h2>En directo</h2><span id="livecount"></span></div><div id="rail"></div></div>
    <div class="sec"><h2>Actividad</h2></div>
    ${feed.length ? `<div class="feed">${feed.map(feedCard).join('')}</div>` : `<div class="grp"><div class="empty"><b>Aún no hay actividad</b></div></div>`}
    ${up.length ? `<div class="sec"><h2>Próximas carreras</h2><button class="sa" data-act="tab" data-t="car">Calendario</button></div><div class="grp">${up.map(raceRow).join('')}</div>` : ''}`;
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
  /* solo se cambian las cifras: si se rehace el botón cada segundo, en iPhone el toque se pierde */
  const st = $('#hstat');
  if (m && !m.done && st) {
    st.innerHTML = heroStats(m);
    $('#hpill').firstElementChild.outerHTML = pillOf(m);
  } else if (m && !m.done) hb.innerHTML = heroBody();
  if (views.heroMap) {
    const r = race(m && !m.done ? m.raceId : S.raceId);
    views.heroMap.setRace(r && r.pts ? r : null);
    views.heroMap.update(m && !m.done ? [m] : [], 'me');
  }
  const L = rankList(runners().filter((x) => !x.me && !x.done)),
    el = $('#rail');
  $('#livewrap').style.display = L.length ? '' : 'none';
  const card = (rn) => {
    const r = race(rn.raceId) || FREE,
      pj = proj(rn, r),
      l = lastP(rn);
    return `<div class="top">${av(rn.name, '', false, rn.avatar)}${r.len ? ringSVG(l.d / r.len, 40, 4, 'var(--acc)') : pillOf(rn)}</div><b>${esc(rn.name)}</b><i>${esc(subOf(rn, r, pj))}</i><div class="pj num">${rn.pre ? '—' : r.len ? fT(pj.fin) : fK(l.d) + ' km'}</div><i>${esc(rn.free ? statusOf(rn) : 'meta estimada')}</i>`;
  };
  const ids = L.map((x) => x.id).join('|'),
    btns = el.querySelectorAll('.fc');
  if (L.length && el.dataset.ids === ids && btns.length === L.length) L.forEach((rn, i) => (btns[i].innerHTML = card(rn)));
  else {
    el.dataset.ids = ids;
    el.innerHTML = L.length ? `<div class="rail">${L.map((rn) => `<button class="fc" data-act="open" data-id="${esc(rn.id)}">${card(rn)}</button>`).join('')}</div>` : '';
  }
  $('#livecount').textContent = L.length || '';
}
