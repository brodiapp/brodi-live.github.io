import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aidPlan, effortFactor, hms, profile, waveFor, STEP } from '../../src/domain/aid.js';

const info = {
  total: 10,
  pts: [
    [2.5, 'A'],
    [5, 'B'],
    [7.5, 'C'],
  ],
  waves: [
    { start: '08:30', cut: ['0:30:00', '1:00:00', '1:30:00', '2:00:00'] },
    { start: '15:30', cut: ['0:20:00', '0:40:00', '1:00:00', '1:20:00'] },
  ],
};

test('esfuerzo: llano 1, subir cuesta más, bajar ayuda pero menos que subir', () => {
  assert.equal(effortFactor(0), 1);
  assert.ok(effortFactor(0.1) > 1.5);
  assert.ok(effortFactor(-0.1) < 1 && effortFactor(-0.1) > 0.75);
});

test('hms', () => assert.equal(hms('2:57:23'), 2 * 3600 + 57 * 60 + 23));

test('ola por hora de salida', () => {
  assert.equal(waveFor(info, new Date(2027, 3, 30, 8, 31).getTime()).start, '08:30');
  assert.equal(waveFor(info, new Date(2027, 3, 30, 15, 29).getTime()).start, '15:30');
  assert.equal(waveFor(info, 0).start, '08:30');
});

test('en llano, sin datos: tiempos = distancia × ritmo y margen con el corte', () => {
  const ele = Array(10000 / STEP + 1).fill(50),
    P = profile(ele, 10000),
    rn = { pings: [], pre: true, goal: 0, start: 0 },
    plan = aidPlan(rn, { len: 10000 }, info, P, 0.3);
  assert.equal(plan.rows.length, 4);
  assert.equal(Math.round(plan.rows[0].t), 750);
  assert.equal(Math.round(plan.rows[3].t), 3000);
  assert.equal(Math.round(plan.rows[0].margin), 1800 - 750);
});

test('la subida retrasa la llegada respecto al llano', () => {
  const n = 10000 / STEP + 1,
    flat = profile(Array(n).fill(0), 10000),
    hill = profile(Array.from({ length: n }, (_, i) => i * 10), 10000),
    rn = { pings: [], pre: true, goal: 0, start: 0 };
  assert.ok(aidPlan(rn, { len: 10000 }, info, hill, 0.3).rows[3].t > aidPlan(rn, { len: 10000 }, info, flat, 0.3).rows[3].t * 1.2);
});

test('con datos: el ritmo propio manda y los pasados usan su tiempo real', () => {
  const P = profile(Array(10000 / STEP + 1).fill(0), 10000),
    pings = [];
  for (let d = 0; d <= 6000; d += 100) pings.push({ t: d * 0.4, d });
  const plan = aidPlan({ pings, pre: false, goal: 0, start: 0 }, { len: 10000 }, info, P, 0.3);
  assert.equal(plan.rows[0].passed, true);
  assert.equal(Math.round(plan.rows[1].t), 2000);
  assert.equal(Math.round(plan.rows[2].t), 3000);
  assert.equal(plan.next.name, 'C');
});

import { AID } from '../../src/data/aid.js';
import { ELE } from '../../src/data/ele.js';

test('datos oficiales coherentes: km crecientes, cortes uno por punto + meta, perfil completo', () => {
  for (const [id, a] of Object.entries(AID)) {
    a.pts.forEach(([km], i) => {
      assert.ok(km > 0 && km < a.total, id + ' km ' + km);
      if (i) assert.ok(km > a.pts[i - 1][0], id + ' orden');
    });
    for (const w of a.waves || []) {
      assert.equal(w.cut.length, a.pts.length + 1, id + ' cortes');
      w.cut.map(hms).forEach((s, i, all) => i && assert.ok(s > all[i - 1], id + ' cortes crecientes'));
    }
    assert.ok(a.src.startsWith('https://'), id + ' fuente');
    assert.ok(ELE[id] && Math.abs(ELE[id].length * STEP - a.total * 1000) < a.total * 30, id + ' perfil');
  }
});
