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

let unlocked = false;

/** Llamar dentro de un toque del usuario. Solo hace falta una vez por sesión. */
export function unlockAudio() {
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

/**
 * Reproduce YA, dentro del toque (iPhone solo deja sonar audio iniciado por un toque).
 * Para volver a escuchar un mensaje desde la bandeja.
 */
export function playNow(text, b64, mime) {
  unlocked = true;
  try {
    speechSynthesis.cancel();
  } catch (e) {}
  if (b64) {
    try {
      if (!el) el = new Audio();
      el.src = 'data:' + (mime || 'audio/mp4') + ';base64,' + b64;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
    return;
  }
  try {
    const u = new SpeechSynthesisUtterance(text),
      v = bestVoice();
    u.lang = v ? v.lang : 'es-ES';
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) {}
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

function speak(text) {
  return new Promise((res) => {
    try {
      const u = new SpeechSynthesisUtterance(text),
        v = bestVoice();
      u.lang = v ? v.lang : 'es-ES';
      if (v) u.voice = v;
      u.rate = 1.02;
      u.onend = u.onerror = () => res();
      speechSynthesis.speak(u);
      setTimeout(res, 2000 + text.length * 90);
    } catch (e) {
      res();
    }
  });
}

function play(src) {
  return new Promise((res) => {
    try {
      if (!el) el = new Audio();
      el.onended = el.onerror = () => res();
      el.src = src;
      const p = el.play();
      if (p && p.catch) p.catch(() => res());
      setTimeout(res, 60000);
    } catch (e) {
      res();
    }
  });
}

/** Pone en cola: los mensajes suenan de uno en uno, nunca a la vez. */
function enqueue(fn) {
  queue = queue.then(fn).catch(() => {});
  return queue;
}

/** Lee un texto con la voz del dispositivo. */
export const say = (text) => enqueue(() => speak(text));

/** Reproduce un clip (base64). Si `intro` viene, lo dice antes con la voz del dispositivo. */
export const playClip = (b64, mime, intro = '') =>
  enqueue(async () => {
    if (intro) await speak(intro);
    await play('data:' + (mime || 'audio/mp4') + ';base64,' + b64);
  });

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
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = pickMime(),
    rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 }),
    chunks = [],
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
  return 'No se pudo usar el micrófono';
}
