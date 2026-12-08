/**
 * La arquitectura se comprueba sola: si alguien importa "hacia arriba", este test falla.
 * Orden de capas: config → lib/data → domain → state → services → ui → main.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const layer = (p) =>
  p === 'config.js' || p === 'ports.js' ? 0
  : p.startsWith('lib/') || p.startsWith('data/') ? 1
  : p.startsWith('domain/') ? 2
  : p.startsWith('state/') ? 3
  : p.startsWith('services/') ? 4
  : p.startsWith('ui/') ? 5
  : 6;
const files = fs.readdirSync(SRC, { recursive: true }).map(String).filter((f) => f.endsWith('.js')).map((f) => f.split(path.sep).join('/'));
const imports = (f) =>
  [...fs.readFileSync(path.join(SRC, f), 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)].map((m) =>
    path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])),
  );

test('ningún módulo importa de una capa superior', () => {
  const bad = [];
  for (const f of files) for (const i of imports(f)) if (layer(i) > layer(f)) bad.push(`${f} → ${i}`);
  assert.deepEqual(bad, []);
});

test('todos los imports apuntan a archivos que existen', () => {
  for (const f of files) for (const i of imports(f)) assert.ok(files.includes(i), `${f} importa ${i}, que no existe`);
});

test('lib y domain son puros: no tocan DOM, almacenamiento ni red', () => {
  const pure = files.filter((f) => f.startsWith('domain/') || ['lib/geo.js', 'lib/polyline.js', 'lib/math.js', 'lib/format.js'].includes(f));
  for (const f of pure) {
    const t = fs.readFileSync(path.join(SRC, f), 'utf8');
    assert.ok(!/\b(document|window|localStorage|fetch|navigator)\b/.test(t), `${f} usa una API del navegador`);
  }
});

test('Leaflet solo se usa en el componente de mapa', () => {
  for (const f of files) {
    if (f === 'ui/components/mapview.js') continue;
    assert.ok(!/\bL\.(marker|polyline|tileLayer|control|divIcon|latLng|latLngBounds)\(/.test(fs.readFileSync(path.join(SRC, f), 'utf8')), `${f} usa Leaflet directamente`);
  }
});

test('Supabase solo se crea en services/backend.js', () => {
  for (const f of files) {
    if (f === 'services/backend.js') continue;
    assert.ok(!/supabase\.createClient/.test(fs.readFileSync(path.join(SRC, f), 'utf8')), `${f} crea un cliente de Supabase`);
  }
});
