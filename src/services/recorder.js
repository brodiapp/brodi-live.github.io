/**
 * Grabación: GPS, cajón de salida, enganche al recorrido, meta automática, modo libre y prueba simulada.
 * No conoce la interfaz: avisa a través de `ports.ui`.
 */
import { addRun } from '../state/history.js';
import { INTV, SIM, SIMSTEP } from '../config.js';
import { ui } from '../ports.js';
import { clamp } from '../lib/math.js';
import { fK, fT } from '../lib/format.js';
import { hav, snap } from '../lib/geo.js';
import { lastP } from '../domain/runner.js';
import { runtime } from '../state/runtime.js';
import { S, save } from '../state/store.js';
import { goalFor, race } from '../state/races.js';
import { push, resetRun } from './sync.js';
import { notifyFollowers } from './push.js';
import { isNative, nativeGps, nativePos } from './native.js';

export let watchId = null;

let wake = null;

export function getPos(ms = 9000) {
  if (isNative()) return nativePos(ms);
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    let done = false;
    const fin = (v) => {
        if (!done) {
          done = true;
          clearTimeout(t);
          res(v);
        }
      },
      t = setTimeout(() => fin(null), ms);
    try {
      navigator.geolocation.getCurrentPosition(
        (p) =>
          fin({
            la: p.coords.latitude,
            lo: p.coords.longitude,
            acc: p.coords.accuracy || 30,
            sp: p.coords.speed,
            ts: Date.now(),
          }),
        () => fin(null),
        { enableHighAccuracy: true, timeout: ms - 400, maximumAge: 4000 },
      );
    } catch (e) {
      fin(null);
    }
  });
}

export function gpsStart() {
  if (watchId != null) return;
  if (isNative()) {
    watchId = 'native';
    nativeGps(true, onFix);
    return;
  }
  if (!navigator.geolocation) return;
  try {
    watchId = navigator.geolocation.watchPosition(
      (p) =>
        onFix({
          la: p.coords.latitude,
          lo: p.coords.longitude,
          acc: p.coords.accuracy || 30,
          sp: p.coords.speed,
          al: p.coords.altitude != null && (p.coords.altitudeAccuracy || 99) < 40 ? Math.round(p.coords.altitude) : null,
          ts: Date.now(),
        }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 1500, timeout: 30000 },
    );
  } catch (e) {}
}

export function gpsStop() {
  if (watchId === 'native') {
    nativeGps(false);
    watchId = null;
    return;
  }
  if (watchId != null) {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch (e) {}
    watchId = null;
  }
}

export async function wakeOn() {
  try {
    if (navigator.wakeLock && (!wake || wake.released)) wake = await navigator.wakeLock.request('screen');
  } catch (e) {}
}

function wakeOff() {
  try {
    wake && wake.release();
  } catch (e) {}
  wake = null;
}

export const running = () => !!(S.me && !S.me.done);

/* ¿tiene sentido marcar meta a mano? solo al final del recorrido o con el GPS junto a la meta */
export function canClaim() {
  const m = S.me,
    r = m && race(m.raceId);
  if (!m || m.pre || !r || !r.len) return false;
  const d = Math.max(lastP(m).d, runtime.cur ? runtime.cur.d : 0);
  if (d >= r.len - Math.max(1500, r.len * 0.04)) return true;
  const e = r.pts[r.pts.length - 1];
  return !!(
    runtime.lastFix &&
    Date.now() - runtime.lastFix.ts < 120000 &&
    d > r.len * 0.5 &&
    hav([runtime.lastFix.la, runtime.lastFix.lo], e) < 400
  );
}

export function begin(mode, r, pos) {
  const m = (S.me = {
    v: 4,
    raceId: mode === 'free' ? 'free' : r.id,
    run: Date.now() % 1e9,
    start: Date.now(),
    pings: [],
    done: false,
    sim: mode === 'sim',
    pre: false,
    off: 0,
    nogps: !pos && mode !== 'sim',
  });
  runtime.cur = null;
  S.sentSeq = 0;
  if (mode === 'sim') {
    m.base = (goalFor(r.id) / r.len) * 0.99;
    m.pings.push({ t: 0, d: 0 });
  } else if (mode === 'free') {
    if (pos) m.pings.push({ t: 0, d: 0, la: pos.la, lo: pos.lo });
  } else {
    m.pings.push({ t: 0, d: 0 });
    if (pos) {
      const dS = hav([pos.la, pos.lo], r.pts[0]),
        s = snap(r, pos.la, pos.lo);
      if (dS <= 250 && (s.d < 60 || s.d > r.len - 400)) {
        m.pre = true;
        m.dStart = dS;
      } else if (s.off <= 90 && s.d < r.len - 300) m.pings[0].d = s.d;
      else m.off = s.off;
    }
  }
  save();
  wakeOn();
  if (!m.sim) gpsStart();
  resetRun()
    .then(push)
    .then(() => !m.sim && notifyFollowers('start', mode === 'free' ? 'Ha salido a correr' : 'Ha empezado · ' + r.name));
  ui.openRunner('me');
  ui.toast(
    m.sim
      ? 'Prueba simulada ×' + SIM
      : m.pre
        ? 'El crono arranca al cruzar la salida'
        : mode === 'free'
          ? 'Modo libre en marcha'
          : '¡En carrera!',
  );
}

function onFix(f) {
  runtime.lastFix = f;
  const m = S.me;
  if (!m || m.done || m.sim || m.pausedAt || f.acc > 120) return;
  m.nogps = false;
  const t = (f.ts - m.start) / 1000;
  if (m.raceId === 'free') {
    const l = m.pings[m.pings.length - 1];
    const al = f.al != null ? { al: f.al } : {};
    if (!l) {
      m.pings.push({ t: Math.max(0, t), d: 0, la: f.la, lo: f.lo, ...al });
      save();
      push();
      return;
    }
    /* tras una pausa, el primer punto vuelve a anclar la ruta sin sumar lo que te hayas movido en pausa */
    if (m.gap || l.la == null) {
      m.gap = false;
      m.pings.push({ t: Math.max(t, l.t + 0.1), d: l.d, la: f.la, lo: f.lo, b: 1, ...al });
      save();
      push();
      return;
    }
    const dist = hav([l.la, l.lo], [f.la, f.lo]),
      dt = t - l.t;
    if (dt < (m.pings.length > 6000 ? 2.9 : 0.9) || dist > dt * 10 + 40) return;
    /* Con buena señal cuenta pasos de 3 m; con señal mala exige más para no sumar el ruido del GPS. */
    const moved = f.acc <= 20 ? dist >= Math.max(3, f.acc * 0.25) : f.acc <= 50 ? dist >= f.acc * 0.6 : dist >= f.acc;
    if (moved || (dt >= 20 && dist >= Math.max(8, f.acc * 0.5))) {
      m.pings.push({ t, d: l.d + dist, la: f.la, lo: f.lo, ...al });
      runtime.cur = null;
      if (m.pings.length % 5 === 0) save();
      if (m.pings.length - S.sentSeq >= 5) push();
    } else if (dt >= 30) {
      /* parado: un punto cada 30 s sin sumar distancia, para que quien te sigue sepa que hay señal */
      m.pings.push({ t, d: l.d, la: l.la, lo: l.lo, ...al });
      runtime.cur = null;
      push();
    } else runtime.cur = { t, d: l.d, la: l.la, lo: l.lo };
    return;
  }
  const r = race(m.raceId);
  if (!r) return;
  const tol = Math.max(60, f.acc * 1.5);
  if (m.pre) {
    const s = snap(r, f.la, f.lo, 0, 500);
    m.dStart = hav([f.la, f.lo], r.pts[0]);
    if (s.off <= tol && s.d >= 25) {
      const v = clamp(f.sp > 0 ? f.sp : 3, 1.5, 7);
      m.start = f.ts - (s.d / v) * 1000;
      m.pre = false;
      m.pings = [
        { t: 0, d: 0 },
        { t: s.d / v, d: s.d },
      ];
      S.sentSeq = 0;
      save();
      resetRun().then(push);
      ui.toast('¡En carrera!');
    }
    return;
  }
  const l = m.pings[m.pings.length - 1],
    ref = runtime.cur && runtime.cur.t > l.t ? runtime.cur : l;
  let s = snap(r, f.la, f.lo, Math.max(0, ref.d - 60), ref.d + Math.max(0, t - ref.t) * 8 + 150);
  if (s.off > tol) {
    const g = snap(r, f.la, f.lo);
    if (g.off <= tol && (m.pings.length <= 1 ? g.d < r.len - 300 : g.d > ref.d && t - ref.t > 90)) s = g;
    else {
      m.off = g.off;
      return;
    }
  }
  m.off = 0;
  const d = Math.max(ref.d, s.d);
  if (d >= r.len - 25 && l.d < r.len) {
    const v = t - ref.t > 1 && d > ref.d ? (d - ref.d) / (t - ref.t) : 3;
    m.pings.push({ t: Math.min(t, ref.t + (r.len - ref.d) / Math.max(1.5, v)), d: r.len });
    runtime.cur = null;
    finishRun('meta');
    return;
  }
  runtime.cur = { t, d };
  if (t - l.t >= INTV || (m.pings.length === 1 && d - l.d > 30)) {
    m.pings.push({ t, d });
    runtime.cur = null;
    save();
    push();
  }
}

export function simStep() {
  const m = S.me;
  if (!m || !m.sim || m.done) return;
  const r = race(m.raceId),
    el = ((Date.now() - m.start) / 1000) * SIM;
  let add = false;
  for (let g = 0; g < 600; g++) {
    const l = lastP(m),
      nt = l.t + SIMSTEP;
    if (nt > el) break;
    add = true;
    const fat = l.d > r.len * 0.7 ? 1 + ((l.d - r.len * 0.7) / (r.len * 0.3)) * 0.05 : 1,
      p = m.base * fat * (1 + 0.02 * Math.sin(l.d / 2300) + (Math.random() - 0.5) * 0.03),
      d = l.d + SIMSTEP / p;
    if (d >= r.len) {
      m.pings.push({ t: l.t + (r.len - l.d) * p, d: r.len });
      finishRun('meta');
      return;
    }
    m.pings.push({ t: nt, d });
  }
  if (add) {
    save();
    if (m.pings.length - S.sentSeq >= 2) push();
  }
}

/* kind: meta (auto) · manual (he llegado) · stop (parar aquí) */
export function finishRun(kind) {
  const m = S.me;
  if (!m || m.done) return;
  if (m.pausedAt) {
    m.start += Date.now() - m.pausedAt;
    m.pausedAt = null;
  }
  const r = race(m.raceId),
    t = ((Date.now() - m.start) / 1000) * (m.sim ? SIM : 1);
  if (m.pre) {
    m.pre = false;
    m.start = Date.now();
    m.pings = [{ t: 0, d: 0 }];
  }
  if (kind === 'manual' && !canClaim()) kind = 'stop';
  if (kind === 'manual' && r.len) m.pings.push({ t: Math.max(t, lastP(m).t + 1), d: r.len });
  else if (kind === 'stop') {
    if (runtime.cur && runtime.cur.t > lastP(m).t) m.pings.push(runtime.cur);
    else if (m.raceId !== 'free' && t > lastP(m).t + 5 && m.pings.length > 1) m.pings.push({ t, d: lastP(m).d });
    m.dnf = m.raceId !== 'free';
  }
  runtime.cur = null;
  m.done = true;
  m.doneAt = Date.now();
  if (!m.sim) addRun(m, { goal: S.goals[m.raceId] || 0, strat: S.strat });
  gpsStop();
  wakeOff();
  save();
  Promise.resolve(push()).then(() => {
    if (!m.sim) notifyFollowers('finish', (m.dnf ? 'Ha parado · ' : r && r.len ? 'En meta · ' : 'Ha terminado · ') + fK(lastP(m).d, 1) + ' km en ' + fT(lastP(m).t));
  });
  ui.toast(m.dnf ? 'Carrera parada' : (m.raceId === 'free' ? 'Guardado · ' : 'Meta · ') + fT(lastP(m).t), 4500);
}

export function discardRun() {
  gpsStop();
  wakeOff();
  S.me = null;
  runtime.cur = null;
  S.sentSeq = 0;
  save();
  resetRun().then(push);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && running() && !S.me.sim) {
    gpsStop();
    gpsStart();
    wakeOn();
  } else if (document.visibilityState !== 'visible') save();
});

addEventListener('pagehide', () => save());

/** Pausa (solo en modo libre): el reloj se para y no se suma distancia hasta reanudar. */
export function pauseRun() {
  const m = S.me;
  if (!m || m.done || m.raceId !== 'free' || m.pausedAt) return;
  m.pausedAt = Date.now();
  runtime.cur = null;
  gpsStop();
  save();
  push();
  ui.toast('En pausa');
}

export function resumeRun() {
  const m = S.me;
  if (!m || m.done || !m.pausedAt) return;
  m.start += Date.now() - m.pausedAt;
  m.pausedAt = null;
  m.gap = true;
  if (!m.sim) gpsStart();
  wakeOn();
  save();
  push();
  ui.toast('Seguimos');
}
