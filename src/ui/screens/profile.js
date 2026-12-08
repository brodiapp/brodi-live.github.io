/**
 * Pantalla Perfil.
 */
import { NS } from '../../config.js';
import { $, esc } from '../../lib/dom.js';
import { runtime } from '../../state/runtime.js';
import { eidOf } from '../../state/selectors.js';
import { S, myName, save } from '../../state/store.js';
import { push } from '../../services/sync.js';
import { I } from '../components/icons.js';
import { toast } from '../components/overlay.js';
import { av, lt, thumbSVG, trackSVG } from '../components/widgets.js';
import { fK, fP, fT, fWhen } from '../../lib/format.js';
import { history } from '../../state/history.js';
import { race } from '../../state/races.js';
import { VIS } from '../present.js';

export function renderPer() {
  const s = S.strava,
    H = history(),
    t0 = new Date().setHours(0, 0, 0, 0),
    wk = t0 - ((new Date().getDay() + 6) % 7) * 864e5,
    mo = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime(),
    tot = (from) => {
      const l = H.filter((h) => h.end >= from);
      return { n: l.length, d: l.reduce((a, h) => a + h.d, 0), t: l.reduce((a, h) => a + (h.raceId === 'free' ? h.mv || h.t : h.t), 0) };
    },
    w = tot(wk),
    m = tot(mo);
  $('#per').innerHTML =
    lt('Perfil', '') +
    `<div class="pf">${av(myName(), 'lg', false, S.strava && S.strava.avatar)}<div class="pn">${esc(s || S.nick ? myName() : 'Tu perfil')}</div><div class="ps">${esc(s ? [s.city, s.country].filter(Boolean).join(', ') || 'Strava conectado' : 'Así te ve quien te sigue')}</div></div>
  <div class="tots"><div><small>Esta semana</small><b class="num">${fK(w.d, 1)} km</b><i>${w.n} ${w.n === 1 ? 'salida' : 'salidas'} · ${fT(w.t)}</i></div><div><small>Este mes</small><b class="num">${fK(m.d, 1)} km</b><i>${m.n} ${m.n === 1 ? 'salida' : 'salidas'} · ${fT(m.t)}</i></div><div><small>Ánimos</small><b class="num">${I.cheer}${runtime.myCheers || 0}</b><i>recibidos</i></div></div>
  <div class="sec"><h2>Tus actividades</h2><span>${H.length || ''}</span></div>
  ${
    H.length
      ? `<div class="grp">${H.map((h) => {
          const r = h.raceId === 'free' ? null : race(h.raceId),
            pts = h.pings.filter((p) => p.la != null).map((p) => [p.la, p.lo]),
            t = r ? h.t : h.mv || h.t,
            c = runtime.cheers[eidOf({ hist: true, id: 'h:' + h.run, raceId: h.raceId })] || { n: 0 };
          return `<button class="row act-row" data-act="open" data-id="h:${esc(h.run)}"><span class="thumb">${pts.length > 1 ? trackSVG(pts, 48, 48) : r && r.pts ? thumbSVG(r) : I.run}</span><div class="tx"><b>${esc(r ? r.name : 'Salida a correr')}</b><i class="num">${esc(fWhen(h.end))} · ${fK(h.d, 2)} km · ${fT(t)} · ${h.d > 50 ? fP(t / h.d) : '–:––'} /km</i></div>${c.n ? `<span class="chs num">${I.cheer}${c.n}</span>` : ''}${I.chev}</button>`;
        }).join('')}</div>`
      : `<div class="grp"><div class="empty"><b>Aún no hay actividades</b></div></div>`
  }
  <div class="sec"><h2>Cuenta</h2></div>
  <div class="grp"><div class="row"><span class="ic sv">S</span><div class="tx"><b>Strava</b><i id="sst">${s ? 'Conectado' : 'Tu nombre y tus recorridos'}</i></div><button class="btn sm ${s ? '' : 'or'}" data-act="strava">${s ? 'Actualizar' : 'Conectar'}</button></div>
  ${s ? '' : `<label class="row"><div class="tx"><b>Tu nombre</b></div><input id="nick" class="inp" value="${esc(S.nick)}" placeholder="Nombre" autocomplete="given-name" maxlength="40" enterkeyhint="done"></label>`}</div>
  <div class="sec"><h2>Privacidad</h2></div><div class="grp">
   <button class="row" data-act="share"><span class="ic">${VIS[S.vis][1]}</span><div class="tx"><b>Quién te ve</b><i>${VIS[S.vis][0]} · ${S.friends.length} ${S.friends.length === 1 ? 'amigo' : 'amigos'}</i></div>${I.chev}</button>
   <button class="row" data-act="pushToggle"><div class="tx"><b>Avisos</b><i>${S.push ? 'Activados en este móvil' : 'Desactivados'}</i></div><span class="tog ${S.push ? 'on' : ''}"></span></button>
   <button class="row" data-act="tLive"><div class="tx"><b>Compartir en vivo</b><i>${S.live ? 'Tu posición viaja cifrada' : 'Nadie ve tu posición'}</i></div><span class="tog ${S.live ? 'on' : ''}"></span></button></div>
  <div class="sec"><h2>GPS</h2></div><div class="grp"><button class="row" data-act="gpsTest"><span class="ic">${I.free}</span><div class="tx"><b>Probar GPS</b><i id="gpst">Comprueba la señal de este dispositivo</i></div>${I.chev}</button>
  <button class="row" data-act="simGo"><span class="ic">${I.play}</span><div class="tx"><b>Prueba simulada</b><i>Simulación ×20</i></div>${I.chev}</button></div>
  <div class="foot">${runtime.online ? 'Conectado al servidor' : 'Sin conexión con el servidor'} · Brodi 2.0${NS ? ' · perfil ' + esc(NS) : ''}</div>`;
  const nk = $('#nick');
  if (nk)
    nk.addEventListener('change', (e) => {
      S.nick = e.target.value.trim().slice(0, 40);
      S.profDirty = true;
      save();
      push();
      renderPer();
      toast('Nombre guardado');
    });
}
