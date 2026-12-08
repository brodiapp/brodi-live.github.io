/**
 * Mapa (Leaflet): recorrido, puntos de control y corredores animados. Es el único módulo que conoce Leaflet.
 */
import { esc } from '../../lib/dom.js';
import { ini } from '../../lib/format.js';
import { posD, sliceD } from '../../lib/geo.js';
import { baseP, estD, lastP, nowOf, planD, proj } from '../../domain/runner.js';

const DARKMQ = matchMedia('(prefers-color-scheme: dark)');

const tileUrl = () =>
  `https://{s}.basemaps.cartocdn.com/${DARKMQ.matches ? 'dark_all' : 'light_all'}/{z}/{x}/{y}{r}.png`;

const maps = new Set();

DARKMQ.addEventListener('change', () => maps.forEach((m) => m.tiles.setUrl(tileUrl())));

const pin = (html, size, cls = '') =>
  L.divIcon({ html, className: 'pin ' + cls, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

const DROP =
  '<svg viewBox="0 0 12 12"><path d="M6 1.2C7.8 3.6 9.3 5.4 9.3 7.2a3.3 3.3 0 0 1-6.6 0C2.7 5.4 4.2 3.6 6 1.2z" fill="currentColor"/></svg>';

export class MapV {
  constructor(el, o = {}) {
    this.o = o;
    this.el = el;
    this.race = undefined;
    this.mk = {};
    this.trk = {};
    this.followOn = false;
    this.focusPos = null;
    const st = !!o.static;
    this.map = L.map(el, {
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      zoomAnimation: !st,
      fadeAnimation: !st,
      markerZoomAnimation: !st,
      wheelPxPerZoomLevel: 90,
      dragging: !st,
      touchZoom: !st,
      doubleClickZoom: !st,
      scrollWheelZoom: !st,
      boxZoom: false,
      keyboard: false,
      bounceAtZoomLimits: false,
    });
    if (o.zoom) L.control.zoom({ position: 'bottomright' }).addTo(this.map);
    this.tiles = L.tileLayer(tileUrl(), { subdomains: 'abcd', maxZoom: 19, minZoom: 2 }).addTo(this.map);
    L.control
      .attribution({ prefix: false, position: o.attr || 'bottomleft' })
      .addAttribution(
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>',
      )
      .addTo(this.map);
    this.gCourse = L.layerGroup().addTo(this.map);
    this.gLive = L.layerGroup().addTo(this.map);
    this.map.setView([40.2, -3.5], 5, { animate: false });
    if (!st)
      this.map.on('dragstart', () => {
        if (this.followOn) {
          this.followOn = false;
          o.onFree && o.onFree();
        }
      });
    maps.add(this);
  }
  pad() {
    const p = typeof this.o.pad === 'function' ? this.o.pad() : this.o.pad || [24, 24, 24, 24];
    return { paddingTopLeft: [p[3], p[0]], paddingBottomRight: [p[1], p[2]] };
  }
  setRace(r) {
    if (this.race === r) return;
    this.race = r;
    this.gCourse.clearLayers();
    this.prog = null;
    this.ghost = null;
    this.fitted = false;
    this._fitFree = false;
    if (!r || !r.pts) return;
    const mini = !!this.o.static,
      G = this.gCourse;
    L.polyline(r.pts, { className: 'ln-case', weight: mini ? 7 : 10, interactive: false }).addTo(G);
    L.polyline(r.pts, { className: 'ln-route', weight: mini ? 3 : 4.5, interactive: false }).addTo(G);
    this.prog = L.polyline([], { className: 'ln-prog', weight: mini ? 4 : 6, interactive: false }).addTo(G);
    const L0 = r.len,
      step = mini
        ? L0 > 60000
          ? 40000
          : L0 > 25000
            ? 10000
            : L0 > 12000
              ? 5000
              : 5000
        : L0 > 60000
          ? 20000
          : L0 > 12000
            ? 5000
            : 1000;
    const aids = (r.aid || []).map((a) => a[0] * 1000);
    if (!mini)
      aids.forEach((m) =>
        L.marker(posD(r, m), {
          icon: pin(`<span class="aidp">${DROP}</span>`, 18),
          interactive: false,
          keyboard: false,
        }).addTo(G),
      );
    for (let k = step; k < L0 - step * 0.45; k += step) {
      if (aids.some((a) => Math.abs(a - k) < 400)) continue;
      L.marker(posD(r, k), {
        icon: pin(`<span class="kmp">${k / 1000}</span>`, 22),
        interactive: false,
        keyboard: false,
      }).addTo(G);
    }
    L.marker(r.pts[0], {
      icon: pin('<span class="stp"></span>', mini ? 14 : 20),
      interactive: false,
      keyboard: false,
      zIndexOffset: 50,
    }).addTo(G);
    if (!r.loop)
      L.marker(r.pts[r.pts.length - 1], {
        icon: pin('<span class="fnp"></span>', mini ? 14 : 20),
        interactive: false,
        keyboard: false,
        zIndexOffset: 50,
      }).addTo(G);
    this.fit(true);
  }
  bounds() {
    if (this.race && this.race.bb) return L.latLngBounds(this.race.bb);
    const pts = [];
    for (const k in this.trk) pts.push(...this.trk[k].getLatLngs());
    for (const k in this.mk) pts.push(this.mk[k].getLatLng());
    return pts.length ? L.latLngBounds(pts).pad(0.15) : null;
  }
  fit(now) {
    if (this.dead) return false;
    const b = this.bounds();
    if (!b || !this.el.clientWidth) return false;
    this.map.fitBounds(b, { ...this.pad(), animate: !now, maxZoom: 16.5 });
    this.fitted = true;
    return true;
  }
  follow(on) {
    if (this.dead) return;
    this.followOn = on;
    if (on && this.focusPos) this.map.setView(this.focusPos, Math.max(this.map.getZoom(), 15), { animate: true });
    else if (!on) this.fit();
  }
  /* list: corredores a pintar; focus: id resaltado */
  update(list, focus) {
    if (this.dead) return;
    const r = this.race && this.race.pts ? this.race : null,
      seen = {},
      seenT = {};
    this.focusPos = null;
    let f = null;
    for (const rn of list) {
      let pos = null;
      if (r && !rn.free) {
        if (rn.pre) continue;
        const pj = proj(rn, r);
        pos = posD(r, estD(rn, r, pj));
      } else {
        const l = lastP(rn);
        if (l.la == null) continue;
        pos = [l.la, l.lo];
      }
      const isF = rn.id === focus,
        key = rn.id,
        sig = (isF ? 'f' : 'n') + ini(rn.name) + (rn.done ? 'd' : '');
      let m = this.mk[key];
      if (!m) {
        m = this.mk[key] = L.marker(pos, {
          icon: this.icon(rn, isF),
          keyboard: false,
          zIndexOffset: isF ? 1000 : 500,
        }).addTo(this.gLive);
        m._sig = sig;
        m._cur = pos.slice();
        m.on('click', () => this.o.onPick && this.o.onPick(key));
      } else if (m._sig !== sig) {
        m.setIcon(this.icon(rn, isF));
        m.setZIndexOffset(isF ? 1000 : 500);
        m._sig = sig;
      }
      m._tgt = pos;
      if (this.o.static) {
        m.setLatLng(pos);
        m._cur = pos.slice();
      }
      seen[key] = 1;
      if (isF) {
        f = rn;
        this.focusPos = pos;
      }
      if (rn.free || !r) {
        const pts = rn.pings.filter((p) => p.la != null).map((p) => [p.la, p.lo]);
        let t = this.trk[key];
        if (!t)
          t = this.trk[key] = L.polyline(pts, {
            className: isF ? 'ln-prog' : 'ln-route',
            weight: isF ? 5 : 4,
            interactive: false,
          }).addTo(this.gLive);
        else {
          if (t._n !== pts.length) t.setLatLngs(pts);
          const el = t.getElement();
          if (el) el.setAttribute('class', (isF ? 'ln-prog' : 'ln-route') + ' leaflet-interactive');
        }
        t._n = pts.length;
        seenT[key] = 1;
      }
    }
    for (const k in this.mk)
      if (!seen[k]) {
        this.mk[k].remove();
        delete this.mk[k];
      }
    for (const k in this.trk)
      if (!seenT[k]) {
        this.trk[k].remove();
        delete this.trk[k];
      }
    if (this.prog) {
      if (f && r && !f.free) {
        this.prog.setLatLngs(sliceD(r, lastP(f).d));
        if (!f.done && !f.pre && baseP(f).d < 50 && !this.o.static) {
          const gp = posD(r, planD(r.len, f.goal, nowOf(f), f.strat));
          if (!this.ghost)
            this.ghost = L.marker(gp, {
              icon: pin('<span class="ghp"></span>', 20),
              interactive: false,
              keyboard: false,
              zIndexOffset: 200,
            }).addTo(this.gCourse);
          else this.ghost.setLatLng(gp);
        } else if (this.ghost) {
          this.ghost.remove();
          this.ghost = null;
        }
      } else {
        this.prog.setLatLngs([]);
        if (this.ghost) {
          this.ghost.remove();
          this.ghost = null;
        }
      }
    }
    if (!this.fitted || (!r && !this._fitFree && Object.keys(this.mk).length)) {
      if (this.fit(true) && !r) this._fitFree = true;
    }
    if (this.followOn && this.focusPos && !this.o.static) {
      const c = this.map.getCenter();
      if (Math.abs(c.lat - this.focusPos[0]) + Math.abs(c.lng - this.focusPos[1]) > 2e-5)
        this.map.panTo(this.focusPos, { animate: true, duration: 0.8 });
    }
  }
  icon(rn, isF) {
    const s = isF ? 34 : 28;
    return pin(`<span class="rnp${isF ? ' f' : ''}${rn.done ? ' d' : ''}">${esc(ini(rn.name))}</span>`, s);
  }
  frame() {
    for (const k in this.mk) {
      const m = this.mk[k];
      if (!m._tgt) continue;
      const dx = m._tgt[0] - m._cur[0],
        dy = m._tgt[1] - m._cur[1];
      if (Math.abs(dx) + Math.abs(dy) < 2e-7) continue;
      if (Math.abs(dx) + Math.abs(dy) > 0.02) m._cur = m._tgt.slice();
      else {
        m._cur[0] += dx * 0.08;
        m._cur[1] += dy * 0.08;
      }
      m.setLatLng(m._cur);
    }
  }
  size() {
    if (!this.dead) this.map.invalidateSize({ animate: false });
  }
  destroy() {
    if (this.dead) return;
    this.dead = true;
    maps.delete(this);
    try {
      this.map.off();
      this.map.stop();
      this.map.remove();
    } catch (e) {}
  }
}

(function loop() {
  maps.forEach((m) => {
    if (!m.o.static && m.el.isConnected) m.frame();
  });
  requestAnimationFrame(loop);
})();
