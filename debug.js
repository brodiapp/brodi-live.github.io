/**
 * Consola de depuración: expone todos los módulos en `window.__brodi`.
 * Solo se carga con `?debug` o con un perfil de prueba `?p=nombre`. La usan los tests de extremo a extremo.
 */
import * as m0 from './config.js';
import * as m1 from './lib/math.js';
import * as m2 from './lib/dom.js';
import * as m3 from './lib/storage.js';
import * as m4 from './lib/format.js';
import * as m5 from './lib/geo.js';
import * as m6 from './lib/polyline.js';
import * as m7 from './lib/crypto.js';
import * as m8 from './data/valencia.js';
import * as m9 from './domain/course.js';
import * as m10 from './domain/runner.js';
import * as m11 from './domain/laps.js';
import * as m12 from './state/store.js';
import * as m13 from './state/races.js';
import * as m14 from './state/selectors.js';
import * as m15 from './services/keys.js';
import * as m16 from './services/recorder.js';
import * as m17 from './services/backend.js';
import * as m18 from './services/sync.js';
import * as m19 from './services/social.js';
import * as m20 from './services/catalog.js';
import * as m21 from './services/strava.js';
import * as m22 from './ui/env.js';
import * as m23 from './ui/components/icons.js';
import * as m24 from './ui/components/overlay.js';
import * as m25 from './ui/components/widgets.js';
import * as m26 from './ui/components/mapview.js';
import * as m27 from './ui/present.js';
import * as m28 from './ui/views.js';
import * as m29 from './ui/screens/home.js';
import * as m30 from './ui/screens/live.js';
import * as m31 from './ui/screens/races.js';
import * as m32 from './ui/screens/profile.js';
import * as m33 from './ui/screens/tracker.js';
import * as m34 from './ui/sheets.js';
import * as m35 from './ui/flows/start.js';
import * as m36 from './ui/actions.js';
import * as m37 from './ui/app.js';
import * as m38 from './state/runtime.js';
import * as m39 from './ports.js';

const all = [
  m0,
  m1,
  m2,
  m3,
  m4,
  m5,
  m6,
  m7,
  m8,
  m9,
  m10,
  m11,
  m12,
  m13,
  m14,
  m15,
  m16,
  m17,
  m18,
  m19,
  m20,
  m21,
  m22,
  m23,
  m24,
  m25,
  m26,
  m27,
  m28,
  m29,
  m30,
  m31,
  m32,
  m33,
  m34,
  m35,
  m36,
  m37,
  m38,
  m39,
];
const find = (k) => all.find((m) => k in m);
window.__brodi = new Proxy(
  {},
  {
    has: (_, k) => typeof k === 'string' && !!find(k),
    get: (_, k) => (typeof k === 'string' && find(k) ? find(k)[k] : undefined),
  },
);
