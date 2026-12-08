import test from 'node:test';
import assert from 'node:assert/strict';
import { hav, prep, posD, snap, simplify } from '../../src/lib/geo.js';
import { decPoly, encPoly } from '../../src/lib/polyline.js';
import { VLC_POLY } from '../../src/data/valencia.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b} ± ${tol}, obtenido ${a}`);

test('hav: un grado de latitud son unos 111,2 km', () => {
  near(hav([41, 2], [42, 2]), 111195, 150);
});

test('polyline: codificar y decodificar devuelve los mismos puntos', () => {
  const pts = [[41.38879, 2.15899], [41.39, 2.16], [-33.86, 151.21]];
  assert.deepEqual(decPoly(encPoly(pts)), pts);
});

test('prep: el recorrido de Valencia mide 42,195 km al ajustarlo a la distancia oficial', () => {
  const r = prep({ pts: decPoly(VLC_POLY), target: 42195 });
  near(r.len, 42195, 1);
  assert.equal(r.cum.length, r.pts.length);
});

test('snap y posD son inversas: un punto del recorrido vuelve a su distancia', () => {
  const r = prep({ pts: decPoly(VLC_POLY), target: 42195 });
  for (const d of [500, 10000, 21097, 35000, 42000]) {
    const [la, lo] = posD(r, d);
    const s = snap(r, la, lo, d - 800, d + 800);
    near(s.d, d, 3, `km ${d / 1000}:`);
    assert.ok(s.off < 2, 'el punto está sobre el trazado');
  }
});

test('snap: un punto a 60 m del trazado da ese desvío', () => {
  const r = prep({ pts: [[41, 2], [41, 2.02]] });
  const s = snap(r, 41 + 60 / 110540, 2.01);
  near(s.off, 60, 2);
  near(s.d, r.len / 2, 5);
});

test('simplify: conserva extremos y no se desvía más que la tolerancia', () => {
  const pts = decPoly(VLC_POLY), sp = simplify(pts, 10);
  assert.deepEqual(sp[0], pts[0]);
  assert.deepEqual(sp[sp.length - 1], pts[pts.length - 1]);
  assert.ok(sp.length < pts.length);
  const r = prep({ pts: sp });
  for (const p of pts) assert.ok(snap(r, p[0], p[1]).off <= 11);
});
