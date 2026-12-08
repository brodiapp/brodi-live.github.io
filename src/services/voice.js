/**
 * Voz: lee mensajes en alto, reproduce notas de voz y graba notas de voz.
 *
 * iPhone solo deja sonar audio después de un toque del usuario. Por eso `unlockAudio()` se llama
 * en el toque de "Empezar" (y en cualquier botón de mensajes): deja preparado un único elemento <audio>
 * y la síntesis de voz para que después los mensajes suenen solos mientras Brodi está abierta.
 */
const SILENT = 'data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

let el = null,
  queue = Promise.resolve();

let unlocked = false,
  actx = null;

/** Llamar dentro de un toque del usuario. Solo hace falta una vez por sesión. */
export function unlockAudio() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) {}
  if (unlocked) return;
  unlocked = true;
  try {
    if (!el) {
      el = new Audio();
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
    }
    el.src = SILENT;
    const p = el.play();
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
  try {
    const u = new SpeechSynthesisUtterance('.');
    u.volume = 0;
    u.lang = 'es-ES';
    speechSynthesis.speak(u);
  } catch (e) {}
}

/* Quién está sonando ahora, para que la interfaz lo marque (la fila de la bandeja, el aviso). */
let listener = null,
  current = null;
/** La interfaz se suscribe aquí: `fn(id | null)` cada vez que empieza o termina un mensaje. */
export const onVoice = (fn) => (listener = fn);
export const playing = () => current;
function mark(id) {
  current = id || null;
  try {
    listener && listener(current);
  } catch (e) {}
}

/* iPhone (iOS 17+): tipo de sesión de audio. 'playback' suena aunque el móvil esté en silencio,
   pero no deja grabar: para grabar se cambia a 'play-and-record' y se vuelve al terminar. */
function session(type) {
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = type;
  } catch (e) {}
}
session('playback');

/* base64 → URL de blob: en iPhone arranca mucho antes que un data: largo */
const urls = new Map();
function srcOf(b64, mime) {
  if (urls.has(b64)) return urls.get(b64);
  let u;
  try {
    const bin = atob(b64),
      a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    u = URL.createObjectURL(new Blob([a], { type: mime || 'audio/mp4' }));
  } catch (e) {
    u = 'data:' + (mime || 'audio/mp4') + ';base64,' + b64;
  }
  if (urls.size > 40) urls.clear();
  urls.set(b64, u);
  return u;
}

/** Para lo que esté sonando (audio o voz). */
export function stopVoice() {
  try {
    if (el) el.pause();
  } catch (e) {}
  try {
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  } catch (e) {}
  mark(null);
}

/**
 * Reproduce YA, dentro del toque (iPhone solo deja sonar audio iniciado por un toque).
 * Para volver a escuchar un mensaje desde la bandeja. Si ese mismo ya suena, lo para.
 */
export function playNow(text, b64, mime, id) {
  unlocked = true;
  if (id && current === id) return stopVoice();
  stopVoice();
  mark(id);
  if (b64) {
    try {
      if (!el) el = new Audio();
      el.onended = el.onerror = () => current === id && mark(null);
      el.src = srcOf(b64, mime);
      const p = el.play();
      if (p && p.catch) p.catch(() => mark(null));
    } catch (e) {
      mark(null);
    }
    return;
  }
  try {
    const u = utter(text);
    u.onend = u.onerror = () => current === id && mark(null);
    speechSynthesis.resume();
    speechSynthesis.speak(u);
  } catch (e) {
    mark(null);
  }
}

function utter(text) {
  const u = new SpeechSynthesisUtterance(text),
    v = bestVoice();
  u.lang = v ? v.lang : 'es-ES';
  if (v) u.voice = v;
  u.rate = 1.02;
  return u;
}

/** La voz en español con mejor calidad disponible en el dispositivo (las "mejoradas" de iOS si están). */
function bestVoice() {
  let vs = [];
  try {
    vs = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
  } catch (e) {}
  const score = (v) =>
    (/premium|enhanced|mejorad|neural|natural|siri/i.test(v.name) ? 10 : 0) +
    (/es[-_]ES/i.test(v.lang) ? 3 : 0) +
    (/m[oó]nica|marisol|paulina|jorge|lucia|elvira|alvaro/i.test(v.name) ? 2 : 0) +
    (v.localService ? 1 : 0);
  return vs.sort((a, b) => score(b) - score(a))[0] || null;
}

function speak(text, id) {
  return new Promise((res) => {
    const done = () => {
      if (id && current === id) mark(null);
      res();
    };
    try {
      const u = utter(text);
      u.onend = u.onerror = done;
      if (id) mark(id);
      speechSynthesis.resume();
      speechSynthesis.speak(u);
      setTimeout(done, 2500 + text.length * 90);
    } catch (e) {
      done();
    }
  });
}

function play(src, onBlocked, id) {
  return new Promise((res) => {
    const done = () => {
      if (id && current === id) mark(null);
      res();
    };
    try {
      if (!el) el = new Audio();
      el.onended = el.onerror = done;
      el.src = src;
      if (id) mark(id);
      const p = el.play();
      if (p && p.catch)
        p.catch(() => {
          onBlocked && onBlocked();
          done();
        });
      setTimeout(done, 60000);
    } catch (e) {
      done();
    }
  });
}

/** Pone en cola: los mensajes suenan de uno en uno, nunca a la vez. */
function enqueue(fn) {
  queue = queue.then(fn).catch(() => {});
  return queue;
}

/** Lee un texto con la voz del dispositivo. */
export const say = (text, id) => enqueue(() => speak(text, id));

/** Reproduce un clip (base64). Si `intro` viene, lo dice antes con la voz del dispositivo. */
export const playClip = (b64, mime, intro = '', onBlocked, id) =>
  enqueue(async () => {
    if (intro) await speak(intro, id);
    await play(srcOf(b64, mime), onBlocked, id);
  });

/* iPhone: el primer toque en cualquier parte deja el audio listo para que los mensajes suenen solos */
if (typeof document !== 'undefined')
  for (const ev of ['touchend', 'click']) document.addEventListener(ev, () => unlockAudio(), { capture: true, passive: true });

/* ---------- grabación de notas de voz ---------- */

export const MAX_REC = 30;

function pickMime() {
  const opts = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm'];
  try {
    for (const m of opts) if (MediaRecorder.isTypeSupported(m)) return m;
  } catch (e) {}
  return '';
}

export const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

const toB64 = (blob) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = rej;
    r.readAsDataURL(blob);
  });

/**
 * Empieza a grabar. Devuelve { stop(), cancel() }.
 * `onLevel(0..1)` recibe el volumen para dibujar la onda; `onAuto()` salta al llegar a MAX_REC segundos.
 * stop() resuelve con { b64, mime, du } (duración en segundos).
 */
export async function startRecording({ onLevel, onAuto } = {}) {
  session('play-and-record');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    session('playback');
    throw e;
  }
  const mime = pickMime();
  let rec;
  for (const o of [{ ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 }, mime ? { mimeType: mime } : {}, {}])
    try {
      rec = new MediaRecorder(stream, o);
      break;
    } catch (e) {}
  if (!rec) {
    stream.getTracks().forEach((t) => t.stop());
    session('playback');
    throw Object.assign(new Error('MediaRecorder'), { name: 'RecorderError' });
  }
  const chunks = [],
    t0 = Date.now();
  let ctx = null,
    raf = 0,
    done = false;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let s = 0;
      for (const v of buf) s += (v - 128) * (v - 128);
      onLevel && onLevel(Math.min(1, Math.sqrt(s / buf.length) / 40));
      raf = requestAnimationFrame(tick);
    };
    tick();
  } catch (e) {}
  rec.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
  rec.start(250);
  const auto = setTimeout(() => onAuto && onAuto(), MAX_REC * 1000);
  const end = () => {
    done = true;
    clearTimeout(auto);
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
    try {
      ctx && ctx.close();
    } catch (e) {}
    session('playback');
  };
  return {
    stop: () =>
      new Promise((res, rej) => {
        if (done) return rej(new Error('stopped'));
        rec.onstop = async () => {
          end();
          const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/mp4').split(';')[0] });
          try {
            res({ b64: await toB64(blob), mime: blob.type, du: Math.round((Date.now() - t0) / 100) / 10 });
          } catch (e) {
            rej(e);
          }
        };
        rec.stop();
      }),
    cancel: () => {
      if (done) return;
      try {
        rec.onstop = null;
        rec.stop();
      } catch (e) {}
      end();
    },
  };
}

/** Explica en palabras por qué no se pudo grabar. */
export function micError(e) {
  const ua = navigator.userAgent || '',
    inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\/|Twitter/i.test(ua);
  if (!window.isSecureContext) return 'El micrófono solo funciona en https://brodiapp.github.io';
  if (inApp) return 'Este navegador de la app no deja grabar: abre el enlace en Safari o Chrome';
  if (e && e.name === 'NotAllowedError')
    return /iPhone|iPad/.test(ua)
      ? 'Permiso denegado. Toca «aA» en la barra de Safari → Ajustes del sitio web → Micrófono → Permitir'
      : 'Permiso denegado. Permite el micrófono en el candado de la barra de direcciones';
  if (e && e.name === 'NotFoundError') return 'No hay micrófono disponible';
  return 'No se pudo usar el micrófono' + (e && e.name ? ' (' + e.name + ')' : '');
}

/**
 * Aviso corto al llegar un mensaje: dos notas suaves (Web Audio, suena aunque el móvil esté en silencio
 * si la sesión de audio lo permite) y vibración donde el navegador la tenga (Android; iPhone no la da en la web).
 */
export function chime() {
  /* la voz espera a que acabe el aviso */
  enqueue(() => new Promise((r) => setTimeout(r, 450)));
  try {
    navigator.vibrate && navigator.vibrate([70, 60, 70]);
  } catch (e) {}
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime + 0.02;
    [
      [880, 0],
      [1318.5, 0.13],
    ].forEach(([f, d]) => {
      const o = actx.createOscillator(),
        g = actx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.35, t + d + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.32);
      o.connect(g).connect(actx.destination);
      o.start(t + d);
      o.stop(t + d + 0.35);
    });
  } catch (e) {}
}
