/**
 * Todas las acciones de la interfaz. Cada botón lleva `data-act="nombre"` y aquí está lo que hace.
 */
import { $, $$ } from '../lib/dom.js';
import { fCode, fK, fP, fT } from '../lib/format.js';
import { decPoly } from '../lib/polyline.js';
import { genCode } from '../lib/crypto.js';
import { lastP, paceAvg, predict } from '../domain/runner.js';
import { runtime } from '../state/runtime.js';
import { S, save } from '../state/store.js';
import { FREE, goalFor, race } from '../state/races.js';
import { byId, meNow } from '../state/selectors.js';
import { rotate } from '../services/keys.js';
import { begin, canClaim, discardRun, finishRun, getPos } from '../services/recorder.js';
import { push, resetRun } from '../services/sync.js';
import { accept, askAccess, sendCheer } from '../services/social.js';
import { addRace } from '../services/catalog.js';
import { connectStrava, stravaRuns } from '../services/strava.js';
import { copy, ov, sheet, toast } from './components/overlay.js';
import { CHEERS, shareURL } from './present.js';
import { stageUpdate, trkOpen, views } from './views.js';
import { renderHoy } from './screens/home.js';
import { vivoBody } from './screens/live.js';
import { carList, chooseRace, pickRace, stravaRoutes } from './screens/races.js';
import { renderPer } from './screens/profile.js';
import { closeTrk, openCourse, openRunner, renderTrk, setMode, upcoming } from './screens/tracker.js';
import { goalSheet, shareSheet, startSheet } from './sheets.js';
import { countdown, startRun } from './flows/start.js';
import { setTab } from './app.js';

export const ACT = {
  tab: (a, id) => {
    if (a.closest('#ov')) ov('');
    if (trkOpen()) closeTrk(true);
    setTab(a.dataset.t || id);
  },
  open: (a, id) => openRunner(id),
  course: () => openCourse(S.raceId),
  pickRace: (a, id) => pickRace(id),
  choose: (a, id) => chooseRace(id),
  back: () => closeTrk(),
  fab: () => startSheet(),
  start: () => {
    if (trkOpen()) closeTrk(true);
    startRun('race');
  },
  go: (a, id) => {
    ov('');
    if (trkOpen()) closeTrk(true);
    if (id.endsWith('!')) {
      const md = id.slice(0, -1);
      countdown(() => begin(md, md === 'free' ? FREE : race(S.raceId), null));
    } else startRun(id);
  },
  seg: (a) => setMode(+a.dataset.m),
  follow: (a) => {
    if (!views.tMap) return;
    const on = !views.tMap.followOn;
    a.classList.toggle('on', on);
    views.tMap.follow(on);
  },
  fit: () => {
    if (views.stage) return views.stage.fit();
    if (S.trk.mode) setMode(0);
    if (views.tMap) {
      $('#fbtn').classList.remove('on');
      views.tMap.follow(false);
    }
  },
  finish: () => {
    const m = S.me;
    if (!m) return;
    const r = race(m.raceId) || FREE;
    const cc = canClaim();
    sheet('Terminar', cc ? 'Si ya has cruzado la meta y el GPS no la ha marcado, elige la primera.' : '', [
      ...(cc ? [{ t: 'He llegado a meta', act: 'fin', id: 'manual' }] : []),
      { t: r.len && !m.pre ? 'Parar aquí' : 'Guardar y terminar', act: 'fin', id: 'stop' },
      { t: 'Descartar', act: 'discard', cls: 'red' },
    ]);
  },
  fin: (a, id) => {
    ov('');
    finishRun(id);
    S.trk.sig = '';
    renderTrk();
  },
  discard: () => {
    ov('');
    discardRun();
    closeTrk();
  },
  newRun: () => {
    S.me = null;
    save();
    push();
    closeTrk();
  },
  startNow: () => {
    const m = S.me;
    if (!m || !m.pre) return;
    m.pre = false;
    m.start = Date.now();
    m.pings = [{ t: 0, d: 0 }];
    S.sentSeq = 0;
    save();
    resetRun().then(push);
    toast('¡En carrera!');
  },
  ovx: () => {
    ov('');
    if (!trkOpen() && S.tab === 'hoy') renderHoy();
  },
  share: () => shareSheet(),
  goal: () => goalSheet(),
  vis: (a, id) => {
    const o = { public: 2, link: 1, friends: 0 };
    if (o[id] < o[S.vis]) rotate();
    S.vis = id;
    save();
    push();
    shareSheet();
  },
  copyLink: () => copy(shareURL(), 'Enlace copiado'),
  copyCode: () => copy(fCode(S.code), 'Código copiado'),
  newCode: () => {
    S.code = genCode();
    rotate();
    save();
    push();
    shareSheet();
    toast('Código nuevo');
  },
  accept: (a, id) => accept(id),
  deny: (a, id) => {
    S.deny.push(id);
    save();
    if (runtime.sb)
      runtime.sb
        .from('follows')
        .update({ status: 'blocked' })
        .eq('follower_id', id)
        .eq('runner_id', runtime.myId)
        .then(() => {});
    shareSheet();
  },
  unfriend: (a, id) => {
    S.friends = S.friends.filter((f) => f.id !== id);
    rotate();
    save();
    if (runtime.sb)
      runtime.sb
        .from('follows')
        .delete()
        .eq('follower_id', id)
        .eq('runner_id', runtime.myId)
        .then(() => push());
    shareSheet();
  },
  tHide: () => {
    S.hideAfter = !S.hideAfter;
    save();
    push();
    shareSheet();
  },
  tLive: () => {
    S.live = !S.live;
    if (!S.live) rotate();
    save();
    push();
    renderPer();
  },
  ask: (a, id) => askAccess(id),
  cheer: (a, id) =>
    sheet(
      'Animar',
      'Le suena en el móvil al momento.',
      CHEERS.map((m) => ({ t: m, act: 'sendCheer', id: id + '|' + m })),
    ),
  sendCheer: (a, id) => {
    ov('');
    const i = id.indexOf('|');
    sendCheer(id.slice(0, i), id.slice(i + 1));
  },
  alert: (a, id) => {
    if (S.alerts[id]) delete S.alerts[id];
    else {
      S.alerts[id] = 1;
      toast('Te aviso 3 min antes');
    }
    save();
    S.trk.sig = '';
    renderTrk();
  },
  alertNext: (a, id) => {
    const rn = byId(id),
      r = rn && race(rn.raceId);
    if (!r) return;
    const nx = upcoming(rn, r, 1)[0];
    if (nx) {
      S.alerts[id + ':' + Math.round(nx.d)] = 1;
      save();
      toast(`Te aviso 3 min antes de ${nx.n}`);
    }
  },
  copySum: () => {
    const rn = meNow();
    if (!rn) return;
    const r = race(rn.raceId) || FREE,
      l = lastP(rn);
    copy(`${r.name} · ${fK(l.d, 2)} km en ${fT(l.t)} · ${fP(paceAvg(rn))} /km`, 'Resumen copiado');
  },
  gadj: (a, id) => {
    S.goals[S.raceId] = Math.max(600, goalFor(S.raceId) + +id);
    save();
    push();
    goalSheet();
  },
  strat: (a, id) => {
    S.strat = id;
    save();
    push();
    goalSheet();
  },
  usePred: () => {
    const p = predict(S.pb);
    if (p) {
      S.goals[S.raceId] = Math.round((p.lo + p.hi) / 2 / 60) * 60;
      save();
      push();
      goalSheet();
    }
  },
  strava: () => {
    S.strava
      ? stravaRuns().then(() => {
          renderPer();
          toast('Actualizado');
        })
      : connectStrava();
  },
  stravaRoutes: () => stravaRoutes(),
  useAct: (a, id) => {
    const x = S.routes.find((q) => String(q.id) === id);
    if (x) addRace(x.name, decPoly(x.poly));
  },
  gpsTest: async () => {
    const el = $('#gpst');
    el.textContent = 'Buscando…';
    const p = await getPos();
    const e2 = $('#gpst');
    if (e2)
      e2.textContent = p
        ? `Señal correcta · precisión ±${Math.round(p.acc)} m`
        : 'Sin señal: revisa el permiso de ubicación';
  },
  kind: (a, id) => {
    S.kind = id;
    $$('#kchips .chip').forEach((c) => c.classList.toggle('on', c.dataset.id === id));
    carList();
  },
  vchip: (a, id) => {
    S.vivo = id;
    S.focus = null;
    vivoBody();
    stageUpdate();
    if (views.stage) views.stage.fit();
    if (views.vivoMap) views.vivoMap.fit();
  },
  vseg: (a, id) => {
    S.vseg = +id;
    vivoBody();
  },
  focus: (a, id) => {
    S.focus = id;
    vivoBody();
    stageUpdate();
  },
};

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const f = ACT[a.dataset.act];
  if (f) f(a, a.dataset.id);
});
