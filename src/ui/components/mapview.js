/**
 * Mapa (MapLibre + OpenFreeMap): recorrido, puntos de control, corredores animados y tu posición GPS.
 * Es el único módulo que conoce la librería de mapas.
 * Coordenadas: en toda la app son [latitud, longitud]; MapLibre usa [longitud, latitud]. La conversión vive aquí.
 */
import { MAP_STYLES } from '../../config.js';
import { esc } from '../../lib/dom.js';
import { ini } from '../../lib/format.js';
import { posD, sliceD } from '../../lib/geo.js';
import { baseP, estD, lastP, nowOf, planD, proj } from '../../domain/runner.js';

const DARKMQ = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : DARKMQ.matches;
};

/** Colores del mapa base, ajustados a la paleta de la app. */
const THEME = {
  light: {
    bg: '#F1EFE9', water: '#D5DEE1', park: '#E0E5D6', res: '#ECEAE3', bld: '#E5E2D9', road: '#FFFFFF',
    minor: '#FAF9F6', casing: '#DEDAD0', label: '#8A877F', halo: '#F5F4EE',
    route: '#2E2E2B', routeCase: '#FFFFFF', acc: '#D97757', fix: '#141413', bld3: '#E3DFD4',
  },
  dark: {
    bg: '#22211F', water: '#191D1F', park: '#262A23', res: '#252422', bld: '#2B2A27', road: '#4A4944',
    minor: '#3A3935', casing: '#2A2927', label: '#8C8A83', halo: '#1F1E1D',
    route: '#C9C7BE', routeCase: '#1F1E1D', acc: '#D97757', fix: '#F5F4EE', bld3: '#34332F',
  },
};
const theme = () => THEME[isDark() ? 'dark' : 'light'];
const styleUrl = () => MAP_STYLES[isDark() ? 'dark' : 'light'];

const ll = (p) => [p[1], p[0]];
const EMPTY = { type: 'FeatureCollection', features: [] };
const line = (pts, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: pts.map(ll) } });
const fc = (features) => ({ type: 'FeatureCollection', features });
/** Círculo de `m` metros alrededor de [lat, lon], como polígono. */
function circle(c, m) {
  const ring = [], kx = 111320 * Math.cos((c[0] * Math.PI) / 180), ky = 110540;
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ring.push([c[1] + (Math.cos(a) * m) / kx, c[0] + (Math.sin(a) * m) / ky]);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

/** Recolorea el mapa base de OpenFreeMap con la paleta de la app. */
function paint(map) {
  const T = theme(), set = (id, prop, v) => { try { map.setPaintProperty(id, prop, v) } catch (e) {} };
  for (const l of map.getStyle().layers || []) {
    if (l.id.startsWith('b-')) continue;
    const id = l.id, prop = l.type === 'fill' ? 'fill-color' : l.type === 'line' ? 'line-color' : l.type === 'background' ? 'background-color' : null;
    if (l.type === 'symbol') {
      set(id, 'text-color', T.label);
      set(id, 'text-halo-color', T.halo);
      continue;
    }
    if (!prop) continue;
    const c =
      l.type === 'background' ? T.bg
      : /water/.test(id) ? T.water
      : /park|wood|grass|landcover/.test(id) ? T.park
      : /residential|landuse/.test(id) ? T.res
      : /building/.test(id) ? T.bld
      : /casing/.test(id) ? T.casing
      : /major_inner|motorway_inner|bridge_inner|subtle/.test(id) ? T.road
      : /highway|road|path|minor/.test(id) ? T.minor
      : null;
    if (c) set(id, prop, c);
  }
}

const maps = new Set();
DARKMQ.addEventListener('change', () => maps.forEach((m) => m.restyle()));

const DROP =
  '<svg viewBox="0 0 12 12"><path d="M6 1.2C7.8 3.6 9.3 5.4 9.3 7.2a3.3 3.3 0 0 1-6.6 0C2.7 5.4 4.2 3.6 6 1.2z" fill="currentColor"/></svg>';

/** Elemento HTML para un marcador. */
function pinEl(html, size, cls = '') {
  const el = document.createElement('div');
  el.className = 'pin ' + cls;
  el.style.width = el.style.height = size + 'px';
  el.innerHTML = html;
  return el;
}

export class MapV {
  /**
   * @param {HTMLElement} el
   * @param {{static?: boolean, pad?: number[]|(() => number[]), attr?: string, zoom?: boolean,
   *          onFree?: () => void, onPick?: (id: string) => void}} o
   *        pad = [arriba, derecha, abajo, izquierda] en píxeles.
   */
  constructor(el, o = {}) {
    this.o = o;
    this.el = el;
    this.race = undefined;
    this.mk = {};
    this.cm = [];
    this.data = { 'b-course': EMPTY, 'b-prog': EMPTY, 'b-tracks': EMPTY, 'b-acc': EMPTY };
    this.followOn = false;
    this.focusPos = null;
    this.mini = !!o.static;
    try {
      this.map = new maplibregl.Map({
        container: el,
        style: styleUrl(),
        center: [-3.5, 40.2],
        zoom: 4.6,
        interactive: !this.mini,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        fadeDuration: 0,
        maxZoom: 18.5,
        cooperativeGestures: false,
      });
    } catch (e) {
      console.warn('mapa', e);
      this.dead = true;
      el.classList.add('nomap');
      return;
    }
    if (this.map.touchZoomRotate) this.map.touchZoomRotate.disableRotation();
    const pos = { topleft: 'top-left', topright: 'top-right', bottomright: 'bottom-right' }[o.attr] || 'bottom-left';
    this.map.addControl(new maplibregl.AttributionControl({ compact: false }), pos);
    if (o.zoom) this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    this.map.on('style.load', () => this.install());
    this.map.on('error', (e) => console.debug('mapa', e && e.error && e.error.message));
    if (!this.mini)
      this.map.on('dragstart', () => {
        if (this.followOn) {
          this.followOn = false;
          o.onFree && o.onFree();
        }
      });
    maps.add(this);
  }
  /** Añade las capas propias encima del mapa base (también tras cambiar a modo oscuro). */
  install() {
    if (this.dead) return;
    const map = this.map, T = theme(), w = this.mini ? 0.7 : 1;
    paint(map);
    for (const k in this.data) if (!map.getSource(k)) map.addSource(k, { type: 'geojson', data: this.data[k] });
    const lay = (id, src, type, paintP) => { if (!map.getLayer(id)) map.addLayer({ id, source: src, type, paint: paintP, layout: type === 'line' ? { 'line-join': 'round', 'line-cap': 'round' } : {} }) };
    lay('b-acc', 'b-acc', 'fill', { 'fill-color': T.fix, 'fill-opacity': 0.1 });
    lay('b-course-case', 'b-course', 'line', { 'line-color': T.routeCase, 'line-width': 10 * w });
    lay('b-course', 'b-course', 'line', { 'line-color': T.route, 'line-width': 4.5 * w });
    lay('b-tracks', 'b-tracks', 'line', { 'line-color': ['case', ['get', 'f'], T.acc, T.route], 'line-width': ['case', ['get', 'f'], 5, 4] });
    lay('b-prog', 'b-prog', 'line', { 'line-color': T.acc, 'line-width': 6 * w });
    /* edificios en 3D al acercarse: se ven al inclinar el mapa siguiendo a un corredor */
    if (!this.mini && map.getSource('openmaptiles') && !map.getLayer('b-bld3d'))
      map.addLayer(
        {
          id: 'b-bld3d',
          type: 'fill-extrusion',
          source: 'openmaptiles',
          'source-layer': 'building',
          minzoom: 14.5,
          paint: {
            'fill-extrusion-color': T.bld3,
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, 0.8],
          },
        },
        'b-acc',
      );
    this.ready = true;
  }
  restyle() {
    if (this.dead) return;
    this.ready = false;
    this.map.setStyle(styleUrl());
  }
  set(name, data) {
    this.data[name] = data;
    const s = this.ready && this.map.getSource(name);
    if (s) s.setData(data);
  }
  /** Padding de encuadre, recortado para que nunca supere el tamaño del mapa. */
  pad() {
    const p = typeof this.o.pad === 'function' ? this.o.pad() : this.o.pad || [24, 24, 24, 24],
      W = this.el.clientWidth, H = this.el.clientHeight,
      kx = Math.min(1, (W - 60) / Math.max(1, p[1] + p[3])), ky = Math.min(1, (H - 60) / Math.max(1, p[0] + p[2]));
    return { top: p[0] * ky, right: p[1] * kx, bottom: p[2] * ky, left: p[3] * kx };
  }
  setRace(r) {
    if (this.dead || this.race === r) return;
    this.race = r;
    this.cm.forEach((m) => m.remove());
    this.cm = [];
    this.ghost = null;
    this.fitted = false;
    this._fitFree = false;
    this.set('b-prog', EMPTY);
    if (!r || !r.pts) return this.set('b-course', EMPTY);
    this.set('b-course', line(r.pts));
    const mini = this.mini, L0 = r.len,
      step = mini ? (L0 > 60000 ? 40000 : L0 > 25000 ? 10000 : 5000) : L0 > 60000 ? 20000 : L0 > 12000 ? 5000 : 1000;
    const add = (p, html, size, cls) => this.cm.push(new maplibregl.Marker({ element: pinEl(html, size, cls) }).setLngLat(ll(p)).addTo(this.map));
    const aids = (r.aid || []).map((a) => a[0] * 1000);
    if (!mini) aids.forEach((m) => add(posD(r, m), `<span class="aidp">${DROP}</span>`, 18, 'z1'));
    for (let k = step; k < L0 - step * 0.45; k += step) {
      if (aids.some((a) => Math.abs(a - k) < 400)) continue;
      add(posD(r, k), `<span class="kmp">${k / 1000}</span>`, 22, 'z1');
    }
    add(r.pts[0], '<span class="stp"></span>', mini ? 14 : 20, 'z2');
    if (!r.loop) add(r.pts[r.pts.length - 1], '<span class="fnp"></span>', mini ? 14 : 20, 'z2');
    this.fit(true);
  }
  bounds() {
    if (this.race && this.race.bb) return [ll(this.race.bb[0]), ll(this.race.bb[1])];
    const pts = [];
    for (const f of this.data['b-tracks'].features) pts.push(...f.geometry.coordinates.map((c) => [c[1], c[0]]));
    for (const k in this.mk) if (this.mk[k]._cur) pts.push(this.mk[k]._cur);
    if (this.fixPos) pts.push(this.fixPos);
    if (!pts.length) return null;
    let a = 90, b = 180, c = -90, d = -180;
    for (const p of pts) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]) }
    const m = Math.max(0.0015, (c - a) * 0.15, (d - b) * 0.15);
    return [[b - m, a - m], [d + m, c + m]];
  }
  fit(now) {
    if (this.dead) return false;
    const b = this.bounds();
    if (!b || this.el.clientWidth < 100 || this.el.clientHeight < 100) return false;
    try {
      this.map.resize();
      if (this.map.getPitch()) this.map.jumpTo({ pitch: 0 });
      this.map.fitBounds(b, { padding: this.pad(), animate: !now, duration: now ? 0 : 600, maxZoom: 16.5 });
    } catch (e) {
      return false;
    }
    this.fitted = true;
    return true;
  }
  follow(on) {
    if (this.dead) return;
    this.followOn = on;
    if (on && this.focusPos)
      this.map.easeTo({ center: ll(this.focusPos), zoom: Math.max(this.map.getZoom(), 16), pitch: 48, duration: 900, padding: this.pad() });
    else if (!on) this.fit();
  }
  /**
   * Pinta corredores.
   * @param {Array} list    Corredores (ver domain/types.js).
   * @param {string} focus  Id del corredor resaltado.
   * @param {{la:number, lo:number, acc:number}|null} fix  Tu última lectura de GPS, si estás grabando.
   */
  update(list, focus, fix = null) {
    if (this.dead) return;
    const r = this.race && this.race.pts ? this.race : null, seen = {}, tracks = [];
    this.focusPos = null;
    let f = null;
    for (const rn of list) {
      let pos = null;
      if (r && !rn.free) {
        if (rn.pre) continue;
        pos = posD(r, estD(rn, r, proj(rn, r)));
      } else {
        const l = lastP(rn);
        if (rn.me && fix && !rn.done) pos = [fix.la, fix.lo];
        else if (l.la != null) pos = [l.la, l.lo];
        else continue;
      }
      const isF = rn.id === focus, key = rn.id, sig = (isF ? 'f' : 'n') + ini(rn.name) + (rn.done ? 'd' : '') + (rn.avatar || '');
      let m = this.mk[key];
      if (!m || m._sig !== sig) {
        if (m) m.remove();
        const s = isF ? 34 : 28,
          el = pinEl(
            `<span class="rnp${isF ? ' f' : ''}${rn.done ? ' d' : ''}">${rn.avatar ? `<img src="${esc(rn.avatar)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${esc(ini(rn.name))}</span>`,
            s,
            isF ? 'z4' : 'z3',
          );
        el.addEventListener('click', (e) => { e.stopPropagation(); this.o.onPick && this.o.onPick(key) });
        const cur = m && m._cur ? m._cur : pos.slice();
        m = this.mk[key] = new maplibregl.Marker({ element: el }).setLngLat(ll(cur)).addTo(this.map);
        m._sig = sig;
        m._cur = cur;
      }
      m._tgt = pos;
      if (this.mini) { m._cur = pos.slice(); m.setLngLat(ll(pos)) }
      seen[key] = 1;
      if (isF) { f = rn; this.focusPos = pos }
      if (rn.free || !r) {
        /* la ruta se corta donde hubo pausa (b) para no dibujar un salto en línea recta */
        let seg = [];
        const flush = () => {
          if (seg.length > 1) tracks.push(line(seg, { f: isF }));
          seg = [];
        };
        for (const p of rn.pings) {
          if (p.la == null) continue;
          if (p.b) flush();
          seg.push([p.la, p.lo]);
        }
        flush();
      }
    }
    for (const k in this.mk) if (!seen[k]) { this.mk[k].remove(); delete this.mk[k] }
    this.set('b-tracks', fc(tracks));
    /* tu posición GPS: punto y círculo de precisión */
    this.fixPos = fix ? [fix.la, fix.lo] : null;
    this.set('b-acc', fix && !this.mini ? fc([circle(this.fixPos, Math.max(5, fix.acc || 0))]) : EMPTY);
    if (fix && !this.mini) {
      if (!this.fixM) this.fixM = new maplibregl.Marker({ element: pinEl('<span class="fixp"></span>', 18, 'z2') }).setLngLat(ll(this.fixPos)).addTo(this.map);
      else this.fixM.setLngLat(ll(this.fixPos));
    } else if (this.fixM) { this.fixM.remove(); this.fixM = null }
    /* tramo hecho y fantasma del objetivo */
    if (f && r && !f.free) {
      this.set('b-prog', line(sliceD(r, lastP(f).d)));
      if (f.goal && !f.done && !f.pre && baseP(f).d < 50 && !this.mini) {
        const gp = posD(r, planD(r.len, f.goal, nowOf(f), f.strat));
        if (!this.ghost) this.ghost = new maplibregl.Marker({ element: pinEl('<span class="ghp"></span>', 20, 'z2') }).setLngLat(ll(gp)).addTo(this.map);
        else this.ghost.setLngLat(ll(gp));
      } else if (this.ghost) { this.ghost.remove(); this.ghost = null }
    } else {
      this.set('b-prog', EMPTY);
      if (this.ghost) { this.ghost.remove(); this.ghost = null }
    }
    if (!this.fitted || (!r && !this._fitFree && (Object.keys(this.mk).length || this.fixPos))) {
      if (this.fit(true) && !r) this._fitFree = true;
    }
    if (this.followOn && this.focusPos && !this.mini) {
      const c = this.map.getCenter();
      if (Math.abs(c.lat - this.focusPos[0]) + Math.abs(c.lng - this.focusPos[1]) > 2e-5)
        this.map.easeTo({ center: ll(this.focusPos), duration: 800, padding: this.pad() });
    }
  }
  /** Mueve los marcadores suavemente hacia su posición nueva (se llama en cada fotograma). */
  frame() {
    for (const k in this.mk) {
      const m = this.mk[k];
      if (!m._tgt) continue;
      const dx = m._tgt[0] - m._cur[0], dy = m._tgt[1] - m._cur[1];
      if (Math.abs(dx) + Math.abs(dy) < 2e-7) continue;
      if (Math.abs(dx) + Math.abs(dy) > 0.02) m._cur = m._tgt.slice();
      else { m._cur[0] += dx * 0.08; m._cur[1] += dy * 0.08 }
      m.setLngLat(ll(m._cur));
    }
  }
  size() {
    if (!this.dead) this.map.resize();
  }
  destroy() {
    if (this.dead) return;
    this.dead = true;
    maps.delete(this);
    try { this.map.remove() } catch (e) {}
  }
}

(function loop() {
  maps.forEach((m) => { if (!m.mini && m.el.isConnected) m.frame() });
  requestAnimationFrame(loop);
})();
