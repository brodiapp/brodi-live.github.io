/**
 * Todas las acciones de la interfaz. Cada botón lleva `data-act="nombre"` y aquí está lo que hace.
 */
import { $, $$ } from '../lib/dom.js';
import { fCode, fK, fP, fT } from '../lib/format.js';
import { decPoly } from '../lib/polyline.js';
import { genCode } from '../lib/crypto.js';
import { lastP, movingPace, movingTime, paceAvg, predict } from '../domain/runner.js';
import { runtime } from '../state/runtime.js';
import { S, save } from '../state/store.js';
import { FREE, goalFor, race } from '../state/races.js';
import { byId, meNow } from '../state/selectors.js';
import { rotate } from '../services/keys.js';
import { begin, canClaim, discardRun, finishRun, getPos, pauseRun, resumeRun } from '../services/recorder.js';
import { loadEntry, push, resetRun } from '../services/sync.js';
import { removeRun } from '../state/history.js';
import { accept, askAccess, cheerEntry } from '../services/social.js';
import { disablePush, enablePush, pushSupport, watch } from '../services/push.js';
import { unlockAudio } from '../services/voice.js';
import { addRace } from '../services/catalog.js';
import { connectStrava, stravaRuns } from '../services/strava.js';
import { clearToast, copy, ov, sheet, toast } from './components/overlay.js';
import { shareURL } from './present.js';
import { stageUpdate, trkOpen, views } from './views.js';
import { renderHoy } from './screens/home.js';
import { vivoBody } from './screens/live.js';
import { carList, chooseRace, pickRace, stravaRoutes } from './screens/races.js';
import { renderPer } from './screens/profile.js';
import { closeTrk, openCourse, openRunner, renderTrk, setMode, upcoming } from './screens/tracker.js';
import { aidSheet } from './screens/aid.js';
import { I } from './components/icons.js';
import { goalSheet, parseTime, shareSheet, startSheet } from './sheets.js';
import { countdown, quickStart, startRun } from './flows/start.js';
import {
  CHEER_LINES,
  cheer,
  composeText,
  composeVoice,
  inbox,
  recAgain,
  recCancel,
  recPlay,
  recSend,
  recStart,
  recStop,
  replayMsg,
  sendText,
  suggest,
} from './flows/messages.js';
import { refresh, setTab } from './app.js';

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
  fab: () => {
    unlockAudio();
    quickStart();
  },
  raceGo: (a, id) => {
    unlockAudio();
    ov('');
    S.raceId = id;
    save();
    startRun('race');
  },
  simGo: () => {
    unlockAudio();
    if (!race(S.raceId)) return toast('Elige antes una carrera para simularla');
    startRun('sim');
  },
  start: () => {
    unlockAudio();
    if (trkOpen()) closeTrk(true);
    startRun('race');
  },
  go: (a, id) => {
    unlockAudio();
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
    sheet('Terminar', '', [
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
    recCancel();
    ov('');
    if (!trkOpen() && S.tab === 'hoy') renderHoy();
  },
  share: () => shareSheet(),
  goal: (a, id) => goalSheet(id || S.raceId),
  goalSave: () => {
    const inp = $('#gtime'),
      t = inp && parseTime(inp.value);
    if (!t) return;
    S.goals[inp.dataset.id] = t;
    save();
    push();
    ov('');
    toast('Liebre a ' + fT(t));
    refresh();
  },
  goalOff: () => {
    const inp = $('#gtime');
    if (inp) delete S.goals[inp.dataset.id];
    save();
    push();
    ov('');
    refresh();
  },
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
  msgMore: (a, id) => {
    const x = runtime.inbox.find((m) => m.id === id) || {};
    sheet(x.a || 'Mensaje', '', [
      { t: 'Eliminar mensaje', act: 'msgDel', id },
      ...(x.from ? [{ t: 'Bloquear a ' + (x.a || 'este usuario'), act: 'block', id: x.from, cls: 'red' }] : []),
    ]);
  },
  msgDel: (a, id) => {
    runtime.inbox = runtime.inbox.filter((x) => x.id !== id);
    S.inbox = S.inbox.filter((x) => x.id !== id);
    save();
    ov('');
    inbox();
  },
  block: (a, id) => {
    ov('');
    if (!S.blocked.includes(id)) S.blocked.push(id);
    const name = (runtime.inbox.find((x) => x.from === id) || {}).a;
    S.blockedNames = { ...(S.blockedNames || {}), [id]: name || 'Usuario' };
    runtime.inbox = runtime.inbox.filter((x) => x.from !== id);
    S.inbox = S.inbox.filter((x) => x.from !== id);
    if (!S.deny.includes(id)) S.deny.push(id);
    if (S.friends.some((f) => f.id === id)) {
      S.friends = S.friends.filter((f) => f.id !== id);
      rotate();
      if (runtime.sb) runtime.sb.from('follows').delete().eq('follower_id', id).eq('runner_id', runtime.myId).then(() => push());
    }
    save();
    toast('Bloqueado');
    inbox();
  },
  unblock: (a, id) => {
    S.blocked = S.blocked.filter((x) => x !== id);
    save();
    inbox();
  },
  msgPref: (a, id) => {
    S.msgs = id;
    save();
    push();
    inbox();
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
  cheer: (a, id) => {
    a.classList.add('sent');
    setTimeout(() => a.classList.remove('sent'), 900);
    cheer(id).then(() => refresh(true));
  },
  msg: (a, id) => composeText(id),
  sugText: (a, id) => suggest(id),
  sendText: (a, id) => sendText(id),
  voice: (a, id) => composeVoice(id),
  recStart: () => recStart(),
  recStop: () => recStop(),
  recPlay: () => recPlay(),
  recAgain: () => recAgain(),
  recSend: () => recSend(),
  inbox: () => {
    unlockAudio();
    inbox();
    if (trkOpen()) renderTrk();
  },
  replay: (a, id) => {
    unlockAudio();
    replayMsg(id);
  },
  pause: () => {
    pauseRun();
    S.trk.sig = '';
    renderTrk();
  },
  resume: () => {
    unlockAudio();
    resumeRun();
    S.trk.sig = '';
    renderTrk();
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
  copySum: (a, id) => {
    const rn = id ? byId(id) : meNow();
    if (!rn) return;
    const r = race(rn.raceId) || FREE,
      l = lastP(rn),
      p = rn.free ? movingPace(rn) : paceAvg(rn);
    copy(`${r.free ? 'Salida' : r.name} · ${fK(l.d, 2)} km en ${fT(rn.free ? movingTime(rn) : l.t)} · ${fP(p)} /km · Brodi`, 'Resumen copiado');
  },
  delHist: (a, id) =>
    sheet('¿Borrar esta actividad?', 'Se borra solo de este móvil.', [{ t: 'Borrar actividad', act: 'delHistOk', id, cls: 'red' }]),
  delHistOk: (a, id) => {
    ov('');
    removeRun(String(id).slice(2));
    closeTrk();
    refresh();
  },
  aidInfo: (a, id) => aidSheet(S.trk.rid ? byId(S.trk.rid) : null, race(S.trk.raceId), id),
  pushToggle: async () => {
    if (S.push) {
      await disablePush();
      return renderPer();
    }
    const s = pushSupport();
    if (s === 'home')
      return sheet('Avisos en iPhone', '', [
        { t: '1 · Toca Compartir', act: 'ovx', ic: I.share },
        { t: '2 · Añadir a pantalla de inicio', act: 'ovx', ic: I.up },
        { t: '3 · Abre Brodi desde el icono', act: 'ovx', ic: I.run },
      ]);
    if (s === 'no') return toast('Este navegador no admite avisos');
    try {
      const ok = await enablePush();
      toast(ok === 'denied' ? 'Permiso denegado en el navegador' : 'Avisos activados');
    } catch (e) {
      toast('No se pudieron activar');
    }
    renderPer();
  },
  watch: async (a, id) => {
    const on = !S.watch.includes(id);
    if (on && !S.push) {
      const s = pushSupport();
      if (s !== 'yes') return ACT.pushToggle();
      const ok = await enablePush().catch(() => false);
      if (ok !== true) return toast('Activa los avisos en Perfil');
    }
    await watch(id, on);
    toast(on ? 'Avisos activados' : 'Avisos desactivados');
    refresh(true);
  },
  feedCheer: async (a, id) => {
    a.classList.add('sent', 'mine');
    const n = a.querySelector('.num');
    if (n) n.textContent = ((runtime.cheers[id] || {}).n || 0) + 1;
    setTimeout(() => a.classList.remove('sent'), 900);
    if (!(await cheerEntry(id, a.dataset.pk, CHEER_LINES[Math.floor(Math.random() * CHEER_LINES.length)]))) toast('No se pudo enviar');
  },
  openFeed: async (a, id) => {
    if (runtime.remote[a.dataset.rid] && runtime.remote[a.dataset.rid].entry === id) return openRunner(a.dataset.rid);
    toast('Cargando…', 8000);
    const rn = await loadEntry(id);
    clearToast();
    if (rn) openRunner(rn.id);
    else toast('No se pudo abrir');
  },
  strat: (a, id) => {
    S.strat = id;
    save();
    push();
    $$('#ov .mini-seg button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    const i = $('#ov .hare-s .row .tx i');
    if (i) i.textContent = id === 'neg' ? 'Segunda mitad más rápida' : 'El mismo ritmo todo el recorrido';
  },
  usePred: () => {
    const p = predict(S.pb),
      inp = $('#gtime');
    if (!p || !inp) return;
    inp.value = fT(Math.round((p.lo + p.hi) / 2 / 60) * 60);
    inp.dispatchEvent(new Event('input'));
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
  region: (a, id) => {
    S.region = id;
    const sc = $('#rchips');
    sc.style.setProperty('--i', ['all', 'es', 'eu', 'world'].indexOf(id));
    $$('#rchips button').forEach((c) => c.classList.toggle('on', c.dataset.id === id));
    carList();
  },
  calJump: (a, id) => {
    const el = document.getElementById('m-' + id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  vchip: (a, id) => {
    S.vivo = id;
    S.focus = null;
    vivoBody();
    stageUpdate();
    if (views.stage) views.stage.fit();
    if (views.vivoMap) views.vivoMap.fit();
  },
  vscope: (a, id) => {
    S.vscope = id;
    S.vivo = null;
    S.focus = null;
    vivoBody();
    stageUpdate();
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
