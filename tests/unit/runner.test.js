import test from 'node:test';
import assert from 'node:assert/strict';
import { lastP, paceAvg, paceNow, splits, timeAt, proj, planT, predict } from '../../src/domain/runner.js';
import { kindOf, checkpoints, wave } from '../../src/domain/course.js';
import { laps } from '../../src/domain/laps.js';
import { fT, fP } from '../../src/lib/format.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b} ± ${tol}, obtenido ${a}`);
/** Corredor a ritmo constante (segundos por metro) con un punto cada `every` segundos. */
const steady = (pace, meters, every = 10, extra = {}) => {
  const pings = [];
  for (let t = 0; t * (1 / pace) <= meters; t += every) pings.push({ t, d: t / pace });
  return { pings, goal: 42195 * pace, start: 0, done: false, pre: false, ...extra };
};

test('formato: tiempos y ritmos', () => {
  assert.equal(fT(3599), '59:59');
  assert.equal(fT(10799), '2:59:59');
  assert.equal(fP(0.256), '4:16');
});

test('parciales: a 4:00/km cada kilómetro sale en 240 s', () => {
  const rn = steady(0.24, 5300);
  const sp = splits(rn, 42195, 1000);
  assert.equal(sp.length, 5);
  for (const s of sp) near(s.split, 240, 0.01);
  near(paceAvg(rn) * 1000, 240, 0.01);
  near(paceNow(rn) * 1000, 240, 0.5);
});

test('timeAt: interpola la hora de paso entre dos puntos', () => {
  const rn = steady(0.3, 3000, 30);
  near(timeAt(rn, 1234), 1234 * 0.3, 0.01);
  assert.equal(timeAt(rn, 999999), null);
});

test('proyección: a ritmo objetivo constante la meta estimada queda cerca del objetivo', () => {
  const r = { len: 42195 }, pace = 10799 / 42195;
  const rn = steady(pace, 20000);
  const pj = proj(rn, r);
  near(pj.fin, 10799, 10799 * 0.04, 'meta:');
  assert.ok(pj.lo <= pj.fin && pj.fin <= pj.hi);
  near(pj.eta(30000), lastP(rn).t + (30000 - lastP(rn).d) * pj.p, 0.01);
});

test('proyección: quien va más lento que el objetivo llega más tarde', () => {
  const r = { len: 42195 };
  const slow = steady((10799 / 42195) * 1.1, 15000, 10, { goal: 10799 });
  assert.ok(proj(slow, r).fin > 10799 * 1.05);
});

test('proyección: terminado devuelve el tiempo real', () => {
  const rn = steady(0.25, 10000, 10, { done: true });
  assert.equal(proj(rn, { len: 10000 }).fin, lastP(rn).t);
});

test('plan: a ritmo constante la mitad del recorrido es la mitad del tiempo', () => {
  near(planT(42195, 10800, 21097.5, 'even'), 5400, 1);
});

test('predicción desde marcas: una media en 1:25 da un maratón cerca de 2:57', () => {
  const p = predict([{ m: 21097, s: 5100 }]);
  near(p.lo, 5100 * Math.pow(2, 1.06), 5);
  assert.equal(predict([]), null);
});

test('tipo de carrera por distancia', () => {
  assert.equal(kindOf(42195), 'marathon');
  assert.equal(kindOf(21097), 'half');
  assert.equal(kindOf(10000), '10k');
  assert.equal(kindOf(85000), 'ultra');
});

test('puntos de control: un maratón incluye la media y termina en meta', () => {
  const c = checkpoints({ len: 42195, kind: 'marathon' });
  assert.ok(c.some((x) => x.n === 'Media'));
  assert.equal(c[c.length - 1].d, 42195);
  for (let i = 1; i < c.length; i++) assert.ok(c[i].d > c[i - 1].d);
});

test('cajón de salida según la marca objetivo', () => {
  const r = { waves: [[0, '08:15', 'A'], [10200, '08:25', 'B'], [10800, '08:35', 'C']] };
  assert.equal(wave(r, 10799)[1], '08:25');
  assert.equal(wave(r, 9000)[1], '08:15');
});

test('vueltas: tres vueltas a una pista de 400 m', () => {
  const c = [41.364, 2.15], R = 400 / (2 * Math.PI), pings = [];
  for (let s = 0; s <= 104; s++) {
    const m = s * 12, a = m / R;
    pings.push({ t: s, d: m, la: c[0] + (R * Math.cos(a)) / 110540, lo: c[1] + (R * Math.sin(a)) / (111320 * Math.cos((c[0] * Math.PI) / 180)) });
  }
  const lp = laps({ pings, done: false });
  assert.equal(lp.length, 3);
  for (const l of lp) {
    near(l.dist, 400, 13);
    near(l.lap, 33.3, 1.5);
  }
});

test('vueltas: una salida en línea recta no cuenta ninguna', () => {
  const pings = Array.from({ length: 200 }, (_, s) => ({ t: s, d: s * 4, la: 41 + (s * 4) / 110540, lo: 2 }));
  assert.equal(laps({ pings, done: true }).length, 0);
});
