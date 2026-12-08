/**
 * Avisos (toast), hojas de acciones y hojas con contenido.
 */
import { $, $$, esc } from '../../lib/dom.js';

let toastT = null;

export function clearToast() {
  clearTimeout(toastT);
  $$('.toast').forEach((t) => t.remove());
}

export function toast(msg, ms = 3200) {
  clearToast();
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  $('#app').appendChild(t);
  toastT = setTimeout(() => t.remove(), ms);
}

export function ov(html) {
  const o = $('#ov');
  o.innerHTML = html;
  o.classList.toggle('on', !!html);
}

export function sheet(title, body, btns) {
  ov(
    `<div class="scrim" data-act="ovx"></div><div class="sheet"><div class="grp">${title ? `<div class="hd"><b>${esc(title)}</b>${body ? esc(body) : ''}</div>` : ''}${btns.map((b) => `<button class="row ${b.cls || ''}" data-act="${b.act}" ${b.id != null ? `data-id="${esc(b.id)}"` : ''}>${b.ic || ''}${esc(b.t)}</button>`).join('')}</div><div class="grp"><button class="row" style="font-weight:600" data-act="ovx">Cancelar</button></div></div>`,
  );
}

export function lsheet(kind, title, html) {
  const cur = $(`#ov .lsheet[data-k="${kind}"] .sb`),
    sc = cur ? cur.scrollTop : 0;
  ov(
    `<div class="scrim" data-act="ovx"></div><div class="lsheet${cur ? ' still' : ''}" data-k="${kind}" role="dialog" aria-label="${esc(title)}"><div class="gr"></div><div class="sh"><span></span><b>${esc(title)}</b><button data-act="ovx">Listo</button></div><div class="sb">${html}</div></div>`,
  );
  $('#ov .sb').scrollTop = sc;
}

export const sheetOpen = (k) => !!$(`#ov .lsheet[data-k="${k}"]`);

export function copy(txt, ok) {
  try {
    navigator.clipboard.writeText(txt).then(
      () => toast(ok),
      () => toast(txt, 7000),
    );
  } catch (e) {
    toast(txt, 7000);
  }
}
