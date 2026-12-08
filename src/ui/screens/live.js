/**
 * Pantalla En vivo: clasificación, gráfico de ritmos comparado y tabla de pasos.
 */
import { clamp } from '../../lib/math.js';
import { $, esc } from '../../lib/dom.js';
import { fC, fK, fP, fT } from '../../lib/format.js';
import { checkpoints } from '../../domain/course.js';
import { baseP, lastP, paceAvg, paceNow, proj, splits, timeAt } from '../../domain/runner.js';
import { runtime } from '../../state/runtime.js';
import { S } from '../../state/store.js';
import { FREE, race } from '../../state/races.js';
import { followCode } from '../../services/social.js';
import { DESK } from '../env.js';
import { I } from '../components/icons.js';
import { av, lt } from '../components/widgets.js';
import { clockAt, gapTo, groups, isFriend, rankList, rname, subOf, visTag } from '../present.js';
import { runners } from '../../state/selectors.js';
import { mkMap, views } from '../views.js';
import { openRunner } from './tracker.js';

export function vivoRace() {
  const g = groups();
  if (S.vivo && g[S.vivo]) return S.vivo;
  const ks = Object.keys(g);
  if (!ks.length) return S.raceId || null;
  if (S.me && g[S.me.raceId]) return (S.vivo = S.me.raceId);
  ks.sort((a, b) => g[b].length - g[a].length);
  return (S.vivo = ks[0]);
}

export function renderVivo() {
  $('#vivo').innerHTML =
    lt('En vivo', '') +
    `<form class="fol" id="folf"><label class="srch">${I.srch}<input id="fcode" placeholder="Código o enlace de un amigo" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"></label><button class="btn sm or">Seguir</button></form>
  <div class="seg in" id="vscope"></div><div class="chips" id="vchips"></div><div class="hero flat"><div class="mp tall" id="vmap"></div></div><div id="vbody"></div>`;
  $('#folf').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#fcode'),
      v = inp.value;
    if (/[A-Z0-9]{4}-?[A-Z0-9]{4}\s*$/i.test(v.trim())) inp.value = '';
    followCode(v);
  });
  if (views.vivoMap) {
    views.vivoMap.destroy();
    views.vivoMap = null;
  }
  if (!DESK) views.vivoMap = mkMap($('#vmap'), { pad: [24, 24, 24, 24], onPick: (id) => openRunner(id) });
  vivoBody();
}

export function vivoBody() {
  const vb = $('#vbody');
  if (!vb) return;
  const g = groups(),
    rid = vivoRace(),
    r = race(rid) || FREE,
    list = rankList(g[rid] || []),
    ks = Object.keys(g),
    nF = runners().filter((x) => isFriend(x)).length,
    nA = runners().length;
  const sc = $('#vscope');
  if (sc) {
    sc.style.cssText = `--i:${S.vscope === 'all' ? 1 : 0};--n:2`;
    sc.innerHTML = [
      ['friends', 'Amigos', nF],
      ['all', 'Todo el mundo', nA],
    ]
      .map(([k, t, n]) => `<button class="${S.vscope === k ? 'on' : ''}" data-act="vscope" data-id="${k}">${t}${n ? ` <span class="num">${n}</span>` : ''}</button>`)
      .join('');
  }
  $('#vchips').innerHTML =
    ks.length > 1
      ? ks
          .map(
            (k) =>
              `<button class="chip ${k === rid ? 'on' : ''}" data-act="vchip" data-id="${esc(k)}">${esc(rname(k))} <span>${g[k].length}</span></button>`,
          )
          .join('')
      : '';
  if (views.vivoMap) {
    views.vivoMap.setRace(r.pts ? r : null);
    views.vivoMap.update(list, S.focus);
  }
  if (S.focus && !list.some((x) => x.id === S.focus)) S.focus = null;
  const lead = list[0],
    segs = r.free || list.length < 1 ? [] : ['Clasificación', 'Ritmos', 'Pasos'],
    seg = segs.length ? S.vseg : 0;
  let h = rid ? `<div class="sec"><h2>${esc(rname(rid))}</h2><span>${list.length ? list.length + (list.length === 1 ? ' corredor' : ' corredores') : ''}</span></div>` : '';
  if (segs.length)
    h += `<div class="seg in" style="--i:${seg};--n:3">${segs.map((s, i) => `<button class="${i === seg ? 'on' : ''}" data-act="vseg" data-id="${i}">${s}</button>`).join('')}</div>`;
  if (!list.length)
    h +=
      S.vscope === 'friends'
        ? `<div class="grp gap"><div class="empty"><b>Ningún amigo corriendo ahora</b>Pega arriba el código o el enlace de un amigo y lo verás aquí en cuanto salga.</div></div>`
        : `<div class="grp gap"><div class="empty"><b>Nadie corre en público ahora</b>Quien comparte en público aparece aquí, en el mapa de su carrera.</div></div>`;
  else if (seg === 0)
    h += `<div class="grp">${list
      .map((rn, i) => {
        const pj = proj(rn, r),
          l = lastP(rn);
        return `<button class="row" data-act="open" data-id="${esc(rn.id)}"><span class="pos num">${i + 1}</span>${av(rn.name, '', rn.me, rn.avatar)}<div class="tx"><b>${esc(rn.name)}${rn.me ? '' : visTag(rn.vis)}${rn.sim ? '<span class="tag">Prueba</span>' : ''}</b><i class="num">${esc(subOf(rn, r, pj))}</i>${r.len && !rn.pre ? `<div class="bar thin"><i style="width:${((l.d / r.len) * 100).toFixed(1)}%"></i></div>` : ''}</div><div class="rt2 num"><b>${rn.pre ? '' : r.len ? fT(pj.fin) : fK(l.d) + ' km'}</b><i>${lead && !rn.pre ? gapTo(lead, rn) : ''}</i></div>${I.chev}</button>`;
      })
      .join(
        '',
      )}</div>${r.len ? '<div class="foot">A la derecha, la hora de meta estimada y la distancia al primero.</div>' : ''}`;
  else if (seg === 1) h += paceBlock(list, r);
  else h += passBlock(list, r);
  if (runtime.locked.length)
    h += `<div class="sec"><h2>Piden permiso</h2></div><div class="grp">${runtime.locked.map((x) => `<div class="row"><span class="av lock">${I.lock}</span><div class="tx"><b>${esc(x.name)}</b><i>${x.asked ? 'Esperando a que te acepte' : 'Solo comparte con amigos'}</i></div><button class="btn sm ${x.asked ? '' : 'or'}" data-act="ask" data-id="${esc(x.id)}" ${x.asked ? 'disabled' : ''}>${x.asked ? 'Enviada' : 'Solicitar'}</button></div>`).join('')}</div>`;
  vb.innerHTML = h;
}

/* gráfico de ritmos por km: el corredor enfocado en naranja, el resto en gris */
function paceBlock(list, r) {
  const step = r.len > 45000 ? 5000 : 1000,
    act = list.filter((x) => x.pings.length > 1),
    focus = S.focus && act.some((x) => x.id === S.focus) ? S.focus : (act[0] || {}).id;
  const series = act
    .map((rn) => ({ rn, sp: splits(rn, r.len, step).filter((s) => s.dist > step * 0.5) }))
    .filter((s) => s.sp.length);
  if (!series.length)
    return `<div class="grp"><div class="empty"><b>Todavía sin ritmos</b>Aparecen al completar el primer kilómetro.</div></div>`;
  const all = series.flatMap((s) => s.sp.map((x) => x.split / x.dist)).sort((a, b) => a - b),
    lo = all[0] * 0.97,
    hi = Math.min(all[all.length - 1], all[Math.floor(all.length * 0.95)] * 1.15) * 1.03;
  const W = 340,
    H = 170,
    X = (m) => 34 + (m / r.len) * (W - 58),
    Y = (p) => 14 + ((clamp(p, lo, hi) - lo) / (hi - lo || 1)) * (H - 40);
  const grid = [0, 0.5, 1]
    .map((f) => {
      const p = lo + (hi - lo) * f;
      return `<line x1="34" x2="${W - 24}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--sep)"/><text x="28" y="${Y(p) + 4}" text-anchor="end">${fP(p)}</text>`;
    })
    .join('');
  const xs = checkpoints(r)
    .filter((c, i, a) => a.length < 7 || i % Math.ceil(a.length / 6) === 0 || i === a.length - 1)
    .filter((c) => c.d >= r.len || X(r.len) - X(c.d) > 30)
    .map(
      (c) =>
        `<text x="${X(c.d)}" y="${H - 6}" text-anchor="middle">${c.d >= r.len ? 'Meta' : String(Math.round(c.d / 100) / 10).replace('.', ',')}</text>`,
    )
    .join('');
  const lines = series
    .sort((a, b) => (a.rn.id === focus) - (b.rn.id === focus))
    .map(({ rn, sp }) => {
      const f = rn.id === focus,
        pts = sp.map((s) => [X(s.m - s.dist / 2), Y(s.split / s.dist)]),
        e = pts[pts.length - 1];
      return `<polyline points="${pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${f ? 'var(--acc)' : 'var(--ink3)'}" stroke-width="${f ? 2.6 : 1.6}" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${e[0]}" cy="${e[1]}" r="${f ? 4 : 3}" fill="${f ? 'var(--acc)' : 'var(--ink3)'}"/>`;
    })
    .join('');
  const rows = rankList(act)
    .map((rn) => {
      const sp = splits(rn, r.len, 1000),
        last = sp[sp.length - 1],
        best = sp.filter((s) => s.dist > 900).reduce((a, s) => (!a || s.split / s.dist < a ? s.split / s.dist : a), 0);
      return `<button class="row ${rn.id === focus ? 'sel' : ''}" data-act="focus" data-id="${esc(rn.id)}">${av(rn.name, '', rn.id === focus, rn.avatar)}<div class="tx"><b>${esc(rn.name)}</b><i class="num">Media ${fP(paceAvg(rn))}${best ? ' · mejor km ' + fP(best) : ''}</i></div><div class="rt2 num"><b>${fP(last && last.dist > 400 ? last.split / last.dist : paceNow(rn))}</b><i>último km</i></div></button>`;
    })
    .join('');
  return `<div class="grp"><svg class="pchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ritmo por kilómetro">${grid}${xs}${lines}</svg></div><div class="foot">Ritmo por km (más arriba, más rápido). Toca un corredor para resaltarlo.</div><div class="grp gap">${rows}</div>`;
}

/* tabla de pasos: hora real o estimada (≈) de cada corredor por cada punto */
function passBlock(list, r) {
  const act = list.filter((x) => !x.pre).slice(0, 8),
    cps = checkpoints(r);
  if (!act.length) return `<div class="grp"><div class="empty"><b>Aún no han salido</b></div></div>`;
  const pjs = act.map((rn) => proj(rn, r));
  return `<div class="grp"><div class="ptw"><table class="pt"><thead><tr><th></th>${act.map((rn) => `<th>${av(rn.name, 'xs', rn.me, rn.avatar)}<span>${esc(rn.name.split(' ')[0])}</span></th>`).join('')}</tr></thead><tbody>${cps
    .map(
      (c) =>
        `<tr><td>${c.n}</td>${act
          .map((rn, i) => {
            const t = timeAt(rn, c.d);
            if (t != null) return `<td class="num"><b>${fT(t)}</b><i>${fC(clockAt(rn, t))}</i></td>`;
            if (rn.done || c.d < baseP(rn).d) return '<td class="num mut">—</td>';
            const e = pjs[i].eta(c.d);
            return `<td class="num mut"><b>≈ ${fT(e)}</b><i>${fC(clockAt(rn, e))}</i></td>`;
          })
          .join('')}</tr>`,
    )
    .join(
      '',
    )}</tbody></table></div></div><div class="foot">Tiempo de carrera y hora del reloj. ≈ es una estimación con su ritmo actual.</div>`;
}
