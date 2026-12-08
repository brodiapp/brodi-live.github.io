/**
 * Detalle de un corredor o de un recorrido: mapa, ritmos, proyección y resumen.
 */
import { clamp } from '../../lib/math.js';
import { $, $$, esc } from '../../lib/dom.js';
import { fC, fD, fDay, fK, fKm, fP, fT, fWhen } from '../../lib/format.js';
import { AIDTX, KIND, checkpoints, courseItems, wave, waveStart } from '../../domain/course.js';
import {
  baseP,
  elevGain,
  kmSplits,
  lastP,
  movingPace,
  movingTime,
  nowOf,
  paceAvg,
  paceNow,
  planT,
  proj,
  splits,
  timeAt,
  vsPlan,
} from '../../domain/runner.js';
import { laps } from '../../domain/laps.js';
import { S, myName } from '../../state/store.js';
import { runtime } from '../../state/runtime.js';
import { FREE, goalFor, race } from '../../state/races.js';
import { byId, cheersOf, runners, scene } from '../../state/selectors.js';
import { running } from '../../services/recorder.js';
import { DESK } from '../env.js';
import { I } from '../components/icons.js';
import { ov, toast } from '../components/overlay.js';
import { av } from '../components/widgets.js';
import { clockAt, pillOf, statusOf, visTag } from '../present.js';
import { fixFor, mkMap, stageUpdate, trkOpen, views } from '../views.js';
import { renderTab } from '../app.js';
import { aidNext, aidSection } from './aid.js';
import { hasAid } from '../../state/aid.js';

function showTrk() {
  const T = S.trk,
    r = race(T.raceId) || FREE;
  $('#trk').classList.add('on');
  T.sig = '';
  if (views.tMap) {
    views.tMap.destroy();
    views.tMap = null;
  }
  if (!DESK) {
    views.tMap = mkMap($('#tmap'), {
      attr: 'topleft',
      pad: () => [150, 28, ($('#tcard').offsetHeight || 250) + 112, 28],
      onFree: () => $('#fbtn').classList.remove('on'),
      onPick: (id) => {
        if (id !== S.trk.rid) openRunner(id);
      },
    });
    views.tMap.setRace(r.pts ? r : null);
    const list = scene(T.raceId, T.rid);
    views.tMap.update(list, T.rid, fixFor(list));
    const fol = !!(T.rid && views.tMap.focusPos);
    $('#fbtn').classList.toggle('on', fol);
    $('#fbtn').style.display = T.rid ? '' : 'none';
    if (fol) requestAnimationFrame(() => views.tMap && views.tMap.follow(true));
  }
  setMode(DESK ? 1 : 0);
  stageUpdate();
  if (views.stage) views.stage.fit();
}

export function openRunner(id) {
  const rn = byId(id);
  if (!rn) return;
  ov('');
  S.trk = { rid: id, raceId: rn.raceId, mode: 0, sig: '' };
  showTrk();
}

export function openCourse(raceId) {
  ov('');
  S.trk = { rid: null, raceId, mode: 0, sig: '' };
  showTrk();
}

export function closeTrk(quiet) {
  if (!trkOpen()) return;
  $('#trk').classList.remove('on');
  const m = views.tMap;
  views.tMap = null;
  if (m) {
    m.followOn = false;
    setTimeout(() => m.destroy(), 450);
  }
  S.trk.rid = null;
  if (!quiet) {
    renderTab();
    if (views.stage) views.stage.fit();
  }
}

export function setMode(m) {
  const T = S.trk;
  T.mode = DESK ? Math.max(1, m) : m;
  const seg = $('#seg');
  seg.style.setProperty('--i', DESK ? T.mode - 1 : T.mode);
  $$('button', seg).forEach((b, i) => b.classList.toggle('on', i === T.mode));
  $('#trk').classList.toggle('solid', T.mode > 0);
  T.sig = '';
  renderTrk();
  $('#tbody').scrollTop = 0;
}

const aidRow = (a, right) =>
  `<div class="row sub"><span class="aid">${I.drop}</span><div class="tx"><b>${typeof a[1] === 'string' && !a[1].startsWith('Km') ? esc(a[1]) + ' · km ' : 'Avituallamiento · km '}${String(a[0]).replace('.', ',')}</b><i>${AIDTX[a[1]] || ''}</i></div>${right ? `<div class="rt num">${right}</div>` : ''}</div>`;

function cardHTML(rn, r) {
  const pj = proj(rn, r),
    l = lastP(rn),
    vp = vsPlan(rn, r),
    now = nowOf(rn),
    pct = r.len ? clamp((l.d / r.len) * 100, 0, 100) : 0;
  const ch = cheersOf(rn);
  let h = `<div class="who">${av(rn.name, '', true, rn.avatar)}<div class="tx"><b>${esc(rn.me ? myName() : rn.name)}${rn.me ? visTag(S.vis) : ''}</b><i>${esc(statusOf(rn))}</i></div>${(rn.me || rn.hist) && ch.n ? `<span class="chc num">${I.cheer}${ch.n}</span>` : ''}${pillOf(rn)}</div>`;
  if (rn.pre)
    return (
      h +
      (rn.me
        ? `<div class="prebox">Crono en la salida</div><div class="act"><button class="btn" data-act="discard">Cancelar</button><button class="btn or grow" data-act="startNow">Arrancar ya</button></div>`
        : `<div class="prebox">Cuando salga, lo verás moverse aquí.</div>`)
    );
  const avgP = rn.free ? movingPace(rn) : paceAvg(rn);
  h += `<div class="big"><div><b>${fK(l.d, l.d < 100000 ? 2 : 1)}<small>km</small></b>distancia</div><div><b>${fT(rn.done ? l.t : now)}</b>tiempo</div><div><b>${fP(rn.done ? avgP : rn.pausedAt ? 0 : paceNow(rn) || (r.len ? pj.p : 0))}</b>${rn.done ? 'ritmo medio' : 'ritmo actual'}</div></div>`;
  if (r.len)
    h += `<div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div><div class="bl num"><span>${vp == null || rn.done ? Math.round(pct) + '%' : fD(vp) + ' vs plan'}</span><span>${rn.done ? (rn.dnf ? '' : 'Final ' + fT(l.t)) : 'Meta ≈ ' + fT(pj.fin) + ' · ' + fC(clockAt(rn, pj.fin))}</span></div>${aidNext(rn, r)}`;
  else {
    const lp = laps(rn),
      ll = lp[lp.length - 1];
    h += `<div class="bl num"><span>Media ${fP(avgP)} /km · ${fT(movingTime(rn))} en movimiento</span><span>${ll ? `Vuelta ${lp.length + (rn.done ? 0 : 1)} · última ${fT(ll.lap)}` : ''}</span></div>`;
  }
  const ab = (act, ic, label, cls = '', id = '') =>
    `<button class="ab ${cls}" data-act="${act}"${id ? ` data-id="${esc(id)}"` : ''}><span>${ic}</span>${label}</button>`;
  /* los botones van en su propio bloque: así no se redibujan cada segundo y el toque nunca se pierde */
  h += '<!--acts-->';
  if (rn.me && !rn.done) {
    const n = S.unread || 0;
    h += `<div class="acts">${ab('share', I.share, 'Compartir')}${ab('inbox', I.tray + (n ? `<em class="num">${n}</em>` : ''), 'Mensajes')}${
      rn.free ? (rn.pausedAt ? ab('resume', I.play, 'Seguir', 'pri') : ab('pause', I.pause, 'Pausa')) : ''
    }${ab('finish', I.stop, 'Terminar')}</div>`;
  } else if (rn.hist)
    h += `<div class="act"><button class="btn sm" data-act="copySum" data-id="${esc(rn.id)}">${I.share}Copiar resumen</button><span class="grow"></span><button class="btn sm" data-act="delHist" data-id="${esc(rn.id)}">Borrar</button></div>`;
  else if (rn.me)
    h += `<div class="act"><button class="btn sm" data-act="copySum">${I.share}Copiar resumen</button><span class="grow"></span><button class="btn sm or" data-act="newRun">Hecho</button></div>`;
  else
  {
    const can = rn.msgs !== 'none' && (rn.msgs !== 'friends' || rn.friend);
    h += `<div class="acts">${!rn.done && runtime.remote[rn.id] ? ab('watch', S.watch.includes(rn.id) ? I.bellOn : I.bell, 'Avisos', S.watch.includes(rn.id) ? 'mine' : '', rn.id) : ''}${
      can
        ? ab('cheer', I.cheer + (ch.n ? `<em class="num">${ch.n}</em>` : ''), rn.done ? 'Felicitar' : 'Ánimo', 'pri' + (ch.mine ? ' mine' : ''), rn.id) + ab('msg', I.bubble, 'Mensaje', '', rn.id) + ab('voice', I.mic, 'Voz', '', rn.id)
        : `<span class="nomsg">${rn.msgs === 'none' ? 'No recibe mensajes' : 'Solo recibe mensajes de amigos'}</span>`
    }</div>`;
  }
  return h;
}

/** Botón de la liebre: muestra el tiempo marcado o invita a ponerlo. */
export const hareBtn = (r) => {
  const g = S.goals[r.id];
  return `<button class="hare${g ? ' on' : ''}" data-act="goal" data-id="${esc(r.id)}">${I.rabbit}<span>${g ? `Liebre <b class="num">${fT(g)}</b> · ${fP(g / r.len)} /km` : 'Ponte una liebre'}</span></button>`;
};

function courseCard(r) {
  const act = r.id === S.raceId;
  return `<div class="who"><div class="tx"><b>${esc(r.name)}</b><i>${[r.city, r.day != null ? fDay(r.day) : '', KIND[r.kind] || ''].filter(Boolean).map(esc).join(' · ')}</i></div>${act ? '<span class="pill">Tu carrera</span>' : ''}</div>
  <div class="big two"><div><b>${fK(r.len, r.len % 1000 ? 1 : 0)}<small>km</small></b>distancia</div><div><b>${r.day != null ? fDay(r.day) : '—'}</b>fecha</div></div>
  ${act ? hareBtn(r) : ''}
  ${running() ? '' : act ? `<button class="btn or wide" data-act="start">${I.run}Empezar</button>` : `<button class="btn or wide" data-act="choose" data-id="${esc(r.id)}">Correr esta carrera</button>`}`;
}

export function upcoming(rn, r, n = 6) {
  const l = lastP(rn),
    src =
      r.poi && r.poi.length
        ? r.poi.map((p) => ({ d: p[0] * 1000, n: p[1] })).concat([{ d: r.len, n: 'Meta' }])
        : checkpoints(r);
  return src.filter((c) => c.d > l.d + 150).slice(0, n);
}

function splitRows(rn, r) {
  const L = r.len,
    l = lastP(rn),
    step = (L || l.d) > 45000 ? 5000 : 1000,
    sp = splits(rn, L, step),
    pj = proj(rn, r),
    ref = L ? rn.goal / L : paceAvg(rn) || 0.3,
    rows = [],
    aids = r.aid || [];
  const aidsIn = (a, b, eta) =>
    aids
      .filter((x) => x[0] * 1000 > a && x[0] * 1000 <= b)
      .forEach((x) => rows.push(aidRow(x, eta ? fC(clockAt(rn, pj.eta(x[0] * 1000))) : '')));
  const lab = (m) => (L && m >= L ? 'Meta' : 'Km ' + fKm(m));
  sp.forEach((s) => {
    const p = s.split / s.dist;
    rows.push(
      `<div class="kr"><span class="k">${lab(s.m)}</span><div><span class="p">${fP(p)}</span><div class="pb"><i style="width:${clamp((ref / p) * 78, 8, 100).toFixed(0)}%"></i></div></div><span class="c">${fT(s.t)}</span><span class="w">${fC(clockAt(rn, s.t))}</span></div>`,
    );
    aidsIn(s.m - s.dist, s.m);
  });
  if (L && !rn.done) {
    let first = true;
    for (let m = (Math.floor(l.d / step) + 1) * step; ; m += step) {
      const mm = Math.min(m, L),
        t = pj.eta(mm);
      rows.push(
        `<div class="kr ${first ? 'now' : 'fut'}"><span class="k">${lab(mm)}</span><div><span class="p">${first ? 'En curso' : fP(pj.p)}</span>${first ? `<div class="pb"><i style="width:${clamp(((l.d - (m - step)) / step) * 100, 0, 100).toFixed(0)}%"></i></div>` : ''}</div><span class="c">≈ ${fT(t)}</span><span class="w">${fC(clockAt(rn, t))}</span></div>`,
      );
      aidsIn(mm - step, mm, true);
      first = false;
      if (mm >= L) break;
    }
  }
  return rows.join('');
}

/** Cabecera de estadísticas y tabla de parciales, como en Strava. */
function stravaHTML(rn, r) {
  const l = lastP(rn),
    sp = kmSplits(rn, r.len || 0),
    full = sp.filter((s) => !s.partial),
    best = full.reduce((a, s) => (!a || s.pace < a.pace ? s : a), null),
    hasAlt = sp.some((s) => s.elev != null),
    total = rn.free ? (rn.done ? l.t : nowOf(rn)) : l.t,
    avgP = l.d > 50 ? total / l.d : 0,
    mv = movingTime(rn),
    gain = elevGain(rn),
    fastest = Math.min(...sp.map((s) => s.pace).filter((p) => p > 0)),
    stat = (v, k) => `<div><b class="num">${v}</b><i>${k}</i></div>`;
  /* Ritmo medio = tiempo total / distancia (lo que espera quien mira). El de movimiento va aparte, como en Strava. */
  let h = `<div class="stats">${stat(fK(l.d, 2) + ' km', 'Distancia')}${stat(fT(total), 'Tiempo')}${stat(fP(avgP) + ' /km', 'Ritmo medio')}${
    rn.free ? stat(fT(mv), 'En movimiento') + stat(fP(movingPace(rn)) + ' /km', 'Ritmo en mov.') : ''
  }${hasAlt ? stat(Math.round(gain) + ' m', 'Desnivel') : ''}${best ? stat(fP(best.pace) + ' /km', 'Mejor km') : ''}</div>`;
  h += lapsHTML(rn);
  h += `<div class="sec${rn.free && laps(rn).length ? '' : ' first'}"><h2>Parciales</h2></div>`;
  if (!sp.length)
    return h + `<div class="grp"><div class="empty"><b>Aún sin parciales</b></div></div>`;
  h += `<div class="sp"><div class="sph"><span>Km</span><span>Ritmo</span><span></span>${hasAlt ? '<span>Desn.</span>' : ''}</div>${sp
    .map((s) => {
      const w = fastest > 0 ? clamp((fastest / s.pace) * 100, 6, 100) : 0;
      return `<div class="spr${s.partial ? ' part' : ''}${best && s === best ? ' best' : ''}"><span class="k num">${s.partial ? fK(s.dist, 2) : s.n}</span><span class="p num">${fP(s.pace)}</span><span class="b"><i style="width:${w.toFixed(0)}%"></i></span>${
        hasAlt ? `<span class="e num">${s.elev == null ? '' : (s.elev > 0 ? '+' : s.elev < 0 ? '−' : '') + Math.abs(Math.round(s.elev))}</span>` : ''
      }</div>`;
    })
    .join('')}</div>`;
  return h;
}

function lapsHTML(rn) {
  if (!rn.free) return '';
  const lp = laps(rn);
  if (!lp.length) return '';
  const best = Math.min(...lp.map((x) => x.lap));
  return `<div class="sec first"><h2>Vueltas</h2><span>${lp.length}</span></div><div class="grp">${lp
    .slice()
    .reverse()
    .map(
      (x) =>
        `<div class="kr"><span class="k">${x.n}</span><div><span class="p ${x.lap === best && lp.length > 1 ? 'good' : ''}">${fT(x.lap)}</span><div class="pb"><i style="width:${clamp((best / x.lap) * 90, 8, 100).toFixed(0)}%"></i></div></div><span class="c">${fP(x.lap / x.dist)}</span><span class="w">${Math.round(x.dist)} m</span></div>`,
    )
    .join('')}</div>`;
}

function summaryHTML(rn, r) {
  const l = lastP(rn),
    sp = splits(rn, r.len, 1000).filter((s) => s.dist > 900),
    best = sp.reduce((a, s) => (!a || s.split / s.dist < a.split / a.dist ? s : a), null),
    th = r.len ? timeAt(rn, r.len / 2) : null,
    fin = r.len && !rn.dnf,
    hasGoal = !!rn.goal;
  return `<div class="ph"><small>${fin ? 'Tiempo final' : 'Tiempo'}</small><b>${fT(l.t)}</b><i>${fin && hasGoal ? `<span class="${l.t <= rn.goal ? 'good' : ''}">${fD(l.t - rn.goal)} vs liebre</span>` : fK(l.d, 2) + ' km'}</i></div>
  <div class="grp"><div class="row"><div class="tx"><b>Ritmo medio</b></div><div class="rt num">${fP(paceAvg(rn))} /km</div></div>${rn.free ? `<div class="row"><div class="tx"><b>En movimiento</b></div><div class="rt num">${fT(movingTime(rn))} · ${fP(movingPace(rn))} /km</div></div>` : ''}${fin && th != null ? `<div class="row"><div class="tx"><b>1ª mitad</b></div><div class="rt num">${fT(th)}</div></div><div class="row"><div class="tx"><b>2ª mitad</b></div><div class="rt num">${fT(l.t - th)} · ${fD(l.t - 2 * th)}</div></div>` : ''}${best ? `<div class="row"><div class="tx"><b>Mejor km</b></div><div class="rt num">Km ${Math.round(best.m / 1000)} · ${fP(best.split / best.dist)}</div></div>` : ''}</div>${rn.me && !DESK ? `<div class="act pad"><button class="btn sm" data-act="copySum">${I.share}Copiar resumen</button><span class="grow"></span><button class="btn sm or" data-act="newRun">Hecho</button></div>` : ''}${r.len ? aidSection(rn, r) : ''}`;
}

function projHTML(rn, r) {
  const pj = proj(rn, r),
    l = lastP(rn),
    L = r.len,
    step = L > 45000 ? 5000 : 1000,
    sp = splits(rn, L, step),
    hasGoal = !!rn.goal,
    gp = hasGoal ? rn.goal / L : pj.p,
    n = Math.ceil(L / step),
    vals = [];
  const b0 = Math.floor(baseP(rn).d / step);
  for (let k = b0; k < n; k++) vals.push(k - b0 < sp.length ? sp[k - b0].split / sp[k - b0].dist : pj.p);
  const mx = Math.max(...vals, gp) * 1.04,
    mn = Math.min(...vals, gp) * 0.9,
    bars = vals
      .map(
        (v, k) =>
          `<i class="${k < sp.length ? 'd' : k === sp.length ? 'n' : ''}" style="height:${(((v - mn) / (mx - mn)) * 100).toFixed(1)}%"></i>`,
      )
      .join(''),
    gy = (gp - mn) / (mx - mn);
  const delta = pj.fin - rn.goal,
    rem = L - l.d,
    need = (rn.goal - l.t) / Math.max(1, rem),
    now = nowOf(rn);
  return `<div class="ph"><small>Meta estimada</small><b>${fT(pj.fin)}</b><i>Llega sobre las ${fC(clockAt(rn, pj.fin))}${hasGoal ? ` · <span class="${delta <= 0 ? 'good' : ''}">${fD(delta)} vs liebre</span>` : ''}</i></div>
  <div class="grp"><div class="chart">${bars}${hasGoal ? `<div class="gl" style="top:${(16 + (1 - gy) * 134).toFixed(0)}px"><span>Liebre ${fP(gp)}</span></div>` : ''}</div><div class="cx"><span>Salida</span><span>Ritmo por ${step === 1000 ? 'km' : '5 km'} · claro = estimado</span><span>Meta</span></div></div>
  ${hasAid(r) ? aidSection(rn, r) : `<div class="sec"><h2>Dónde verle</h2></div><div class="grp">${upcoming(rn, r)
    .map((c) => {
      const t = pj.eta(c.d),
        key = rn.id + ':' + Math.round(c.d);
      return `<div class="row"><div class="tx"><b>${esc(c.n)}</b><i class="num">${c.n.startsWith('Km') || c.d >= L ? '' : 'Km ' + fKm(c.d) + ' · '}en ${fT(Math.max(0, (t - now) / (rn.speed || 1)))}</i></div><div class="rt big num">${fC(clockAt(rn, t))}</div>${rn.me ? '' : `<button class="ib" data-act="alert" data-id="${esc(key)}" aria-label="Avisarme">${S.alerts[key] ? I.bellOn : I.bell}</button>`}</div>`;
    })
    .join('')}</div>`}
  ${hasGoal ? `<div class="sec"><h2>Para ir con la liebre</h2></div><div class="grp"><div class="row"><div class="tx"><b>Ritmo necesario</b><i>${fK(rem, 1)} km restantes</i></div><div class="rt big num">${need > 0 ? fP(need) : '—'}</div></div></div>` : ''}`;
}

export function renderTrk() {
  const T = S.trk,
    r = race(T.raceId) || FREE;
  if (!trkOpen()) return;
  const rn = T.rid ? byId(T.rid) : null;
  if (T.rid && !rn) {
    const was = T.rid;
    closeTrk();
    if (was !== 'me') toast('Ya no está visible');
    return;
  }
  const live = rn && r.len && !rn.done && !rn.pre,
    labs = rn ? ['Mapa', 'Ritmos', live ? 'Proyección' : 'Resumen'] : ['Mapa', 'Recorrido', 'Plan'];
  $$('#seg button').forEach((b, i) => {
    if (b.textContent !== labs[i]) b.textContent = labs[i];
  });
  $('#tt').innerHTML = rn
    ? `<b>${esc(rn.me ? 'Tu carrera' : rn.hist ? 'Tu actividad' : rn.name)}</b><i>${esc(r.free ? (rn.end ? fWhen(rn.end) : 'Modo libre') : r.name)}</i>`
    : `<b>${esc(r.name)}</b><i>${fK(r.len, r.len % 1000 ? 1 : 0)} km</i>`;
  const card = rn ? cardHTML(rn, r) : courseCard(r),
    ce = DESK ? $('#tcardD') : $('#tcard'),
    [main, acts = ''] = card.split('<!--acts-->');
  if (!ce._parts) {
    ce.innerHTML = '<div class="cm"></div><div class="ca"></div>';
    ce._parts = [ce.firstChild, ce.lastChild];
  }
  const [cm, ca] = ce._parts;
  if (cm._h !== main) {
    cm.innerHTML = main;
    cm._h = main;
  }
  if (ca._h !== acts) {
    ca.innerHTML = acts;
    ca._h = acts;
  }
  if (T.mode === 0) return;
  const sig = [
    T.mode,
    T.rid,
    T.raceId,
    rn ? rn.pings.length : 0,
    rn ? rn.done : 0,
    T.mode === 2 && rn ? Math.floor(nowOf(rn) / 20) : T.mode === 1 && rn && !rn.done ? Math.floor(Date.now() / 5000) : 0,
    Object.keys(S.alerts).length,
    S.goals[r.id] || 0,
    S.strat,
  ].join('|');
  if (sig === T.sig) return;
  T.sig = sig;
  let h = '';
  if (rn) {
    if (rn.pre)
      h = `<div class="grp"><div class="empty"><b>Aún no ha salido</b></div></div>`;
    else if (T.mode === 1) h = stravaHTML(rn, r);
    else h = live ? projHTML(rn, r) : summaryHTML(rn, r);
  } else if (T.mode === 1) {
    const it = courseItems(r);
    h = `<div class="grp">${
      it.length
        ? it
            .map((x) =>
              x.k === 'aid'
                ? aidRow(x.a)
                : x.k === 'gel'
                  ? `<div class="row sub"><span class="aid">${I.gel}</span><div class="tx"><b>Geles · km ${String(x.km).replace('.', ',')}</b></div></div>`
                  : `<div class="row"><div class="tx"><b>${esc(x.n)}</b><i>Km ${fKm(x.km * 1000)}</i></div></div>`,
            )
            .join('')
        : checkpoints(r)
            .map(
              (c) =>
                `<div class="row"><div class="tx"><b>${c.n}</b></div><div class="rt num">${fK(c.d, 1)} km</div></div>`,
            )
            .join('')
    }${r.cut ? `<div class="row"><div class="tx"><b>Corte en el km ${r.cut.km} · ${r.cut.clock}</b><i>Límite ${r.cut.limit}</i></div></div>` : ''}</div>`;
  } else {
    const g = S.goals[r.id] || goalFor(r.id),
      own = !!S.goals[r.id],
      st0 = r.day != null ? waveStart(r, g) : null,
      w = wave(r, g);
    h = `<div class="ph"><small>${own ? (st0 ? 'Llegada con tu liebre' : 'Tu liebre') : 'Pasos orientativos'}</small><b>${st0 ? fC(st0 + g * 1000) : fT(g)}</b><i class="num">${w ? 'Sales a las ' + w[1] + ' · ' : ''}${fT(g)} · ${fP(g / r.len)} min/km</i></div><div class="gadj">${hareBtn(r)}</div>
    <div class="sec"><h2>Pasos previstos</h2></div><div class="grp">${checkpoints(r)
      .map((c) => {
        const t = planT(r.len, g, c.d, S.strat);
        return `<div class="row"><div class="tx"><b>${c.n}</b></div><div class="rt num">${fT(t)}${st0 ? ' · ' + fC(st0 + t * 1000) : ''}</div></div>`;
      })
      .join('')}</div>
    ${aidSection(null, r)}
    ${r.waves ? `<div class="sec"><h2>Cajones</h2></div><div class="grp">${r.waves.map((x) => `<div class="row"><div class="tx"><b class="num">${x[1]}</b></div><div class="rt num ${w && w[1] === x[1] ? 'good' : ''}">${x[2]}</div></div>`).join('')}</div>` : ''}`;
  }
  $('#tbin').innerHTML = h;
}
