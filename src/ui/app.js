/**
 * Arranque de la interfaz: pestañas, refresco, reloj de un segundo y conexión inicial.
 */
import { $, $$ } from '../lib/dom.js';
import { fK, fKm, fT } from '../lib/format.js';
import { checkpoints } from '../domain/course.js';
import { lastP, nowOf, proj } from '../domain/runner.js';
import { runtime } from '../state/runtime.js';
import { S, save } from '../state/store.js';
import { race } from '../state/races.js';
import { meNow, runners, scene } from '../state/selectors.js';
import { hasAid, planFor } from '../state/aid.js';
import { notifyFollowers } from '../services/push.js';
import { idKeys } from '../services/keys.js';
import { finishRun, gpsStart, gpsStop, running, simStep, wakeOn, watchId } from '../services/recorder.js';
import { initBackend } from '../services/backend.js';
import { push, sync } from '../services/sync.js';
import { notify } from '../services/inbox.js';
import { followCode, loadCheers } from '../services/social.js';
import { refreshCatalog } from '../services/catalog.js';
import { claimLoop, refreshStravaProfile, stravaReturn } from '../services/strava.js';
import { DESK } from './env.js';
import { ov, sheetOpen } from './components/overlay.js';
import { MapV } from './components/mapview.js';
import { groups, rankList } from './present.js';
import { fixFor, stageUpdate, trkOpen, views } from './views.js';
import { ACT } from './actions.js';
import { renderHoy, tickHoy } from './screens/home.js';
import { renderVivo, vivoBody, vivoRace } from './screens/live.js';
import { carList, renderCar } from './screens/races.js';
import { renderPer } from './screens/profile.js';
import { closeTrk, openRunner, renderTrk } from './screens/tracker.js';
import { shareSheet } from './sheets.js';

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (S.stravaState && !S.strava) claimLoop();
    sync();
  }
});

export function setTab(t) {
  if (trkOpen()) closeTrk(true);
  S.tab = t;
  $$('.scr').forEach((s) => s.classList.toggle('on', s.id === 's-' + t));
  $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
  renderTab();
  if (views.stage) views.stage.fit();
}

export function renderTab() {
  ({ hoy: renderHoy, vivo: renderVivo, car: renderCar, per: renderPer })[S.tab]();
  $('#fab').classList.toggle('run', running());
  stageUpdate();
}

export function refresh(light) {
  if (sheetOpen('share')) shareSheet();
  if (trkOpen()) {
    S.trk.sig = '';
    renderTrk();
  } else if (light) {
    if (S.tab === 'hoy') tickHoy();
    else if (S.tab === 'vivo') vivoBody();
    else if (S.tab === 'car') carList();
  } else renderTab();
  stageUpdate();
}

$$('.scr').forEach((s) =>
  s.addEventListener('scroll', () => s.classList.toggle('scrolled', s.scrollTop > 40), { passive: true }),
);

let tk = 0;

const fired = {};

function tick() {
  tk++;
  simStep();
  const m = S.me;
  if (m && m.done && S.hideAfter && !m.hid && Date.now() - (m.doneAt || 0) > 30 * 60e3) {
    m.hid = true;
    save();
    push();
  }
  if (m && !m.done && tk % 5 === 0 && m.pings.length > S.sentSeq) push();
  /* al pasar por un avituallamiento, aviso a quien me sigue */
  if (m && !m.done && !m.sim && !m.pre && tk % 5 === 2) {
    const r = race(m.raceId);
    if (hasAid(r)) {
      const p = planFor(meNow(), r),
        n = p ? p.rows.filter((x) => x.passed && !x.fin).length : 0;
      if (n > (m.aidN || 0)) {
        const x = p.rows[n - 1];
        m.aidN = n;
        save();
        notifyFollowers('aid', 'Pasa por ' + x.name + ' · km ' + fKm(x.d));
      }
    }
  }
  if (!running() && watchId != null) gpsStop();
  for (const key in S.alerts) {
    if (fired[key]) continue;
    const i = key.lastIndexOf(':'),
      rn = runtime.remote[key.slice(0, i)],
      d = +key.slice(i + 1);
    if (!rn || rn.pre) continue;
    const r = race(rn.raceId);
    if (!r || rn.done || lastP(rn).d >= d) {
      delete S.alerts[key];
      continue;
    }
    const left = (proj(rn, r).eta(d) - nowOf(rn)) / (rn.speed || 1);
    if (left <= 180) {
      fired[key] = 1;
      delete S.alerts[key];
      save();
      const c = (r.poi || [])
        .map((p) => ({ d: p[0] * 1000, n: p[1] }))
        .concat(checkpoints(r))
        .find((c) => Math.abs(c.d - d) < 2);
      notify(`${rn.name} llega a ${c ? c.n : 'km ' + fK(d)} en ${fT(Math.max(0, left))}`);
    }
  }
  if (trkOpen()) {
    if (views.tMap)
      views.tMap.update(...((l) => [l, S.trk.rid, fixFor(l)])(scene(S.trk.raceId, S.trk.rid)));
    renderTrk();
  } else if (S.tab === 'hoy') {
    if (tk % 2 === 0 || running()) {
      const rl = $('#rail .rail'),
        sl = rl ? rl.scrollLeft : 0;
      tickHoy();
      const r2 = $('#rail .rail');
      if (r2) r2.scrollLeft = sl;
    }
  } else if (S.tab === 'vivo') {
    if (tk % 3 === 0) vivoBody();
    else if (views.vivoMap) views.vivoMap.update(rankList(groups()[vivoRace()] || []), S.focus);
  }
  stageUpdate();
  $('#fab').classList.toggle('run', running());
}

export function boot() {
  $('#app').addEventListener('scroll', (e) => { if (e.target.scrollLeft) e.target.scrollLeft = 0 });
  if (DESK) {
    views.stage = new MapV($('#stage'), {
      pad: () => [56, 56, 56, 56],
      attr: 'bottomleft',
      zoom: true,
      onPick: (id) => openRunner(id),
    });
    requestAnimationFrame(() => views.stage.size());
  }
  const h = location.hash.slice(1),
    code = /^seguir-[A-Z0-9-]{8,9}$/i.test(h) ? h : null;
  setTab(code ? 'vivo' : ['hoy', 'vivo', 'car', 'per'].includes(h) ? h : 'hoy');
  if (running() && !S.me.sim) {
    gpsStart();
    wakeOn();
  }
  setInterval(tick, 1000);
  setInterval(() => {
    if (document.visibilityState === 'visible') sync();
  }, 5000);
  /* vuelta de la app nativa: suma lo que corrió con la pantalla bloqueada */
  window.addEventListener('brodi-native-resume', () => {
    const m = S.me,
      r = m && race(m.raceId);
    if (m && !m.done && r && r.len && m.pings[m.pings.length - 1].d >= r.len - 25) finishRun('meta');
    push();
    refresh();
  });
  /* ánimos de las actividades a la vista (en vivo, feed y las tuyas); repinta solo si cambian */
  let chSig = '';
  const cheerTick = async () => {
    if (document.visibilityState !== 'visible') return;
    await loadCheers([
      ...Object.values(runtime.remote).map((d) => d.entry),
      ...runtime.feed.map((f) => f.eid),
      ...Object.values(S.entries || {}),
      ...Object.values(runtime.archive).map((d) => d.entry),
    ]);
    const sig = JSON.stringify(runtime.cheers) + runtime.myCheers;
    if (sig === chSig) return;
    chSig = sig;
    if (trkOpen()) {
      S.trk.sig = '';
      renderTrk();
    } else if (S.tab === 'hoy') renderHoy();
    else if (S.tab === 'per') renderPer();
  };
  setTimeout(cheerTick, 3000);
  setInterval(cheerTick, 15000);
  /* si hay versión nueva publicada, recarga sola. También durante una salida: queda guardada y el GPS
     se retoma al cargar. Nunca con una hoja abierta (escribiendo o grabando). */
  const build = (document.querySelector('meta[name=brodi-build]') || {}).content;
  if (build)
    setInterval(async () => {
      if (document.visibilityState !== 'visible' || document.querySelector('#ov > *')) return;
      try {
        const t = await fetch(location.pathname + '?v=' + Date.now(), { cache: 'no-store' }).then((r) => r.text());
        const m = t.match(/brodi-build" content="([^"]+)/);
        if (m && m[1] !== build) {
          save();
          const u = new URL(location.href);
          u.searchParams.set('v', m[1].replace(/\D/g, '').slice(0, 12));
          location.replace(u.toString());
        }
      } catch (e) {}
    }, 60000);
  initBackend().then(async (ok) => {
    if (ok) {
      try {
        await idKeys();
        await stravaReturn();
        await push();
        refreshCatalog();
        refreshStravaProfile();
        await sync();
      } catch (e) {
        console.warn('backend', e);
      }
    }
    refresh();
    if (code) {
      history.replaceState(null, '', location.pathname + location.search);
      followCode(code);
    }
  });
  addEventListener('hashchange', () => {
    const x = location.hash.slice(1);
    if (/^seguir-/i.test(x)) {
      history.replaceState(null, '', location.pathname + location.search);
      followCode(x);
    }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#ov .sheet, #ov .lsheet')) ACT.ovx();
  });
  matchMedia('(min-width:900px)').addEventListener('change', () => location.reload());
}
