/**
 * Mensajes entre quien sigue y quien corre.
 *
 * Quien sigue: ánimo con un toque, mensaje escrito (lo lee una voz) y nota de voz grabada.
 * Quien corre: aviso arriba al recibir algo (banner) y bandeja de mensajes.
 */
import { $, esc } from '../../lib/dom.js';
import { fC, fT } from '../../lib/format.js';
import { S, myShort, save } from '../../state/store.js';
import { runtime } from '../../state/runtime.js';
import { sendMessage } from '../../services/social.js';
import { replay } from '../../services/inbox.js';
import { restoreAudio } from '../../services/sync.js';
import { onVoice, playing } from '../../services/voice.js';
import { MAX_REC, canRecord, micError, startRecording, unlockAudio } from '../../services/voice.js';
import { I } from '../components/icons.js';
import { lsheet, ov, toast } from '../components/overlay.js';
import { av } from '../components/widgets.js';

export const CHEER_LINES = ['¡Vamos!', '¡Qué bien vas!', 'Mantén el ritmo', '¡A por ello!', 'Estoy contigo'];
const CHEERS = CHEER_LINES;
const SUGGEST = ['¡Vamos!', 'Vas genial', 'Te espero en meta', 'Bebe agua', 'Último empujón', 'Disfruta'];
const MAXLEN = 140;
const first = (n) => String(n || '').split(' ')[0];

/* ---------- quien sigue ---------- */

/** Un toque: manda un ánimo. */
export function cheer(id) {
  unlockAudio();
  const rn = runtime.remote[id] || runtime.archive[id];
  if (!rn) return Promise.resolve(false);
  return sendMessage(id, { k: 'cheer', m: CHEERS[Math.floor(Math.random() * CHEERS.length)] });
}

/** Hoja para escribir un mensaje. */
export function composeText(id) {
  const rn = runtime.remote[id];
  if (!rn) return;
  lsheet(
    'msg',
    'Mensaje',
    `<div class="cmp">
      <div class="to">${av(rn.name, '', false, rn.avatar)}<div><small>Para</small><b>${esc(rn.name)}</b></div></div>
      ${myShort() === 'Tú' ? `<label class="field me"><input id="mname" placeholder="Tu nombre (para que sepa quién eres)" maxlength="40" autocomplete="given-name"></label>` : ''}
      <div class="field"><textarea id="mtext" rows="4" maxlength="${MAXLEN}" placeholder="Escribe algo para ${esc(first(rn.name))}…" enterkeyhint="send"></textarea>
        <div class="cmpf"><span id="mcount" class="num">0/${MAXLEN}</span><button class="send" id="msend" data-act="sendText" data-id="${esc(id)}" aria-label="Enviar" disabled>${I.send}</button></div></div>
      <div class="chips sug">${SUGGEST.map((s) => `<button class="chip" data-act="sugText" data-id="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    </div>`,
  );
  const ta = $('#mtext'),
    upd = () => {
      $('#mcount').textContent = ta.value.length + '/' + MAXLEN;
      $('#msend').disabled = !ta.value.trim();
    };
  ta.addEventListener('input', upd);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (ta.value.trim()) sendText(id);
    }
  });
  setTimeout(() => ta.focus(), 250);
}

export function suggest(text) {
  const ta = $('#mtext');
  if (!ta) return;
  ta.value = (ta.value.trim() ? ta.value.trim() + ' ' : '') + text;
  ta.dispatchEvent(new Event('input'));
  ta.focus();
}

/** Si quien escribe aún no tiene nombre, lo guarda antes de enviar. */
function takeName() {
  const n = $('#mname');
  if (n && n.value.trim()) {
    S.nick = n.value.trim().slice(0, 40);
    S.profDirty = true;
    save();
  }
}

export async function sendText(id) {
  takeName();
  const ta = $('#mtext'),
    m = ta ? ta.value.trim().slice(0, MAXLEN) : '';
  if (!m) return;
  const b = $('#msend');
  if (b) {
    b.disabled = true;
    b.classList.add('busy');
  }
  if (await sendMessage(id, { k: 'text', m })) ov('');
  else if (b) {
    b.disabled = false;
    b.classList.remove('busy');
  }
}

/* grabación */
let R = null; // { id, ctl, t0, timer, clip }

function recUI() {
  const rn = runtime.remote[R.id],
    st = R.clip ? 'done' : R.ctl ? 'rec' : 'idle';
  lsheet(
    'rec',
    'Nota de voz',
    `<div class="rec ${st}">
      <div class="to">${av(rn ? rn.name : '', '', false, rn && rn.avatar)}<div><small>Para</small><b>${esc(rn ? rn.name : '')}</b></div></div>
      <div class="wave" id="wave">${'<i></i>'.repeat(32)}</div>
      <div class="rt num" id="rtime">${st === 'done' ? fT(R.clip.du) : st === 'rec' ? '0:00' : '0:' + MAX_REC}</div>
      ${
        st === 'done'
          ? `<div class="recb"><button class="rbtn ghost" data-act="recPlay" aria-label="Escuchar">${I.play}</button></div>
             <div class="ha"><button class="btn" data-act="recAgain">Repetir</button><button class="btn or" data-act="recSend">${I.send}Enviar</button></div>`
          : `<div class="recb"><button class="rbtn ${st === 'rec' ? 'on' : ''}" data-act="${st === 'rec' ? 'recStop' : 'recStart'}" aria-label="${st === 'rec' ? 'Parar' : 'Grabar'}">${st === 'rec' ? I.stop : I.mic}</button></div>
             <div class="hint">${st === 'rec' ? 'Toca para terminar' : 'Hasta ' + MAX_REC + ' s'}</div>`
      }
    </div>`,
  );
}

export function composeVoice(id) {
  unlockAudio();
  if (!runtime.remote[id]) return;
  if (!canRecord()) return toast(micError(null), 7000);
  R = { id, ctl: null, clip: null };
  recUI();
}

export async function recStart() {
  if (!R || R.ctl) return;
  try {
    const bars = () => [...document.querySelectorAll('#wave i')];
    let k = 0;
    R.ctl = await startRecording({
      onLevel: (v) => {
        const b = bars();
        if (!b.length) return;
        k = (k + 1) % 3;
        if (k) return;
        for (let i = 0; i < b.length - 1; i++) b[i].style.height = b[i + 1].style.height;
        b[b.length - 1].style.height = Math.max(8, Math.round(v * 100)) + '%';
      },
      onAuto: () => recStop(),
    });
    R.t0 = Date.now();
    recUI();
    R.timer = setInterval(() => {
      const el = $('#rtime');
      if (el) el.textContent = fT((Date.now() - R.t0) / 1000);
    }, 250);
  } catch (e) {
    toast(micError(e), 7000);
    R.ctl = null;
    recUI();
  }
}

export async function recStop() {
  if (!R || !R.ctl) return;
  clearInterval(R.timer);
  try {
    R.clip = await R.ctl.stop();
  } catch (e) {
    R.clip = null;
  }
  R.ctl = null;
  if (R.clip && R.clip.du < 0.6) {
    R.clip = null;
    toast('Demasiado corta');
  }
  recUI();
}

export function recPlay() {
  if (!R || !R.clip) return;
  const a = new Audio('data:' + R.clip.mime + ';base64,' + R.clip.b64);
  a.play().catch(() => {});
}

export function recAgain() {
  if (!R) return;
  R.clip = null;
  recUI();
}

export async function recSend() {
  if (!R || !R.clip) return;
  const { id, clip } = R;
  if (await sendMessage(id, { k: 'voice', m: '', au: clip.b64, mt: clip.mime, du: clip.du })) {
    R = null;
    ov('');
  }
}

/** Al cerrar la hoja, si se estaba grabando, se descarta. */
export function recCancel() {
  if (R && R.ctl) R.ctl.cancel();
  if (R) clearInterval(R.timer);
  R = null;
}

/* ---------- quien corre ---------- */

const what = (x) => (x.k === 'voice' ? `Nota de voz · ${fT(x.du || 0)}` : x.m);

/** Aviso arriba al recibir algo. Tocarlo abre la bandeja. */
export function banner(x) {
  if (document.querySelector('#ov .lsheet[data-k="inbox"]')) return inbox();
  document.querySelectorAll('.banner').forEach((b) => b.remove());
  const b = document.createElement('button');
  b.className = 'banner';
  b.dataset.act = x.blocked ? 'replay' : 'inbox';
  if (x.blocked) b.dataset.id = x.id;
  b.innerHTML = `${av(x.a, 'xs', false, x.avatar)}<b>${esc(x.a)}</b><i>${x.k === 'voice' ? I.mic : ''}${esc(x.blocked ? 'Toca para escuchar' : what(x))}</i>`;
  $('#app').appendChild(b);
  setTimeout(() => b.remove(), x.blocked ? 12000 : 4500);
}

export function inbox() {
  /* tras recargar, los audios se vuelven a bajar del servidor */
  if (runtime.inbox.some((x) => !x.au && !x.noau && x.k !== 'cheer'))
    restoreAudio().then((n) => n && document.querySelector('#ov .lsheet[data-k="inbox"]') && inbox());
  S.unread = 0;
  save();
  const L = runtime.inbox;
  lsheet(
    'inbox',
    'Mensajes',
    (L.length
      ? `<div class="grp gap">${L.map(
          (x) =>
            `<div class="row msg${playing() === x.id ? ' on' : ''}"><button class="mm" data-act="replay" data-id="${esc(x.id)}">${av(x.a, '', false, x.avatar)}<div class="tx"><b>${esc(x.a)}</b><i>${x.k === 'voice' ? I.mic : x.k === 'cheer' ? I.cheer : ''}${esc(what(x))}</i></div><span class="rt num">${fC(x.at)}</span><span class="ib pl">${I.play}<i class="eq"><b></b><b></b><b></b></i></span></button><button class="ib more" data-act="msgMore" data-id="${esc(x.id)}" aria-label="Opciones">···</button></div>`,
        ).join('')}</div>`
      : `<div class="grp gap"><div class="empty"><b>Aún no hay mensajes</b></div></div>`) +
      msgPrefs(),
  );
}

export async function replayMsg(id) {
  const x = runtime.inbox.find((m) => m.id === id);
  if (x && !x.au && !x.noau && x.k !== 'cheer') {
    for (const b of document.querySelectorAll('.row.msg [data-act=replay]')) if (b.dataset.id === id) b.parentElement.classList.add('on');
    await restoreAudio();
  }
  replay(id);
}

/** Quién puede escribirte y a quién has bloqueado. */
export function msgPrefs() {
  const o = [
    ['all', 'Todos los que te siguen'],
    ['friends', 'Solo amigos'],
    ['none', 'Nadie'],
  ];
  return `<div class="sec"><h2>Quién puede escribirte</h2></div><div class="grp">${o
    .map(([k, t]) => `<button class="row" data-act="msgPref" data-id="${k}"><div class="tx"><b>${t}</b></div>${S.msgs === k ? I.ck : ''}</button>`)
    .join('')}</div>${
    S.blocked.length
      ? `<div class="sec"><h2>Bloqueados</h2><span>${S.blocked.length}</span></div><div class="grp">${S.blocked
          .map((b) => `<div class="row"><div class="tx"><b>${esc((S.blockedNames || {})[b] || 'Usuario')}</b></div><button class="btn sm" data-act="unblock" data-id="${esc(b)}">Desbloquear</button></div>`)
          .join('')}</div>`
      : ''
  }`;
}

/* Marca en pantalla el mensaje que está sonando (y lo desmarca al acabar). */
onVoice((id) => {
  for (const r of document.querySelectorAll('.row.msg.on')) r.classList.remove('on');
  if (!id) return;
  for (const b of document.querySelectorAll('.row.msg [data-act=replay]'))
    if (b.dataset.id === id) b.parentElement.classList.add('on');
});
