/**
 * Genera `index.html` en la raíz: toda la app en un único archivo (estilos, librerías y código dentro).
 * Es lo que sirve GitHub Pages. No se edita a mano: se regenera desde `app.html` + `src/` + `styles/`.
 * `app.html` es la misma app cargando los módulos sueltos, para desarrollar sin compilar.
 *
 *   npm run build
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const safe = (js) => js.replace(/\n\/\/# sourceMappingURL=\S+\s*$/, '\n').replace(/<\/script/gi, '<\\/script');

const out = await build({ entryPoints: [path.join(ROOT, 'src/main.js')], bundle: true, format: 'iife', target: 'es2020', minify: true, write: false, legalComments: 'none' });
const app = out.outputFiles[0].text;

let html = read('app.html');
html = html.replace(/[ \t]*<link rel="stylesheet" href="([^"]+)" \/>\n/g, (_, href) => `<style>${read(href)}</style>\n`);
html = html.replace(/[ \t]*<script src="([^"]+)"><\/script>\n/g, (_, src) => `<script>${safe(read(src))}</script>\n`);
html = html.replace(/[ \t]*<script type="module" src="src\/main\.js"><\/script>\n/, () => `<script>${safe(app)}</script>\n`);
if (/href="styles\/|src="(src|vendor)\//.test(html)) throw new Error('quedan referencias a archivos externos');
html = html.replace('<title>Brodi</title>', `<title>Brodi</title>\n    <meta name="brodi-build" content="${new Date().toISOString()}" />`);

fs.writeFileSync(path.join(ROOT, 'index.html'), html);
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB');
