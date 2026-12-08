// Regla de diseño: nada de frases explicativas en la interfaz (ver CLAUDE.md).
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : f.endsWith('.js') ? [join(d, f)] : []));

test('la interfaz no tiene frases explicativas', () => {
  const bad = [];
  for (const f of files('src/ui')) {
    const s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    for (const m of s.matchAll(/>([^<>${}`]{45,})<|'([^'<>${}`]{45,})'/g)) {
      const t = (m[1] || m[2]).trim();
      if (t.split(/\s+/).length >= 7 && !/[=;(){}]/.test(t)) bad.push(f + ': ' + t);
    }
  }
  assert.deepStrictEqual(bad, []);
});
