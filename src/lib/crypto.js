/**
 * Primitivas de cifrado (AES-GCM, base64, códigos aleatorios). Sin estado.
 */
export const genCode = () => {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
    v = crypto.getRandomValues(new Uint8Array(8));
  let s = '';
  for (const x of v) s += A[x % A.length];
  return s;
};

function b64(buf) {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s);
}

export const ub64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const newKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));

export const CR = crypto.subtle;

export const te = new TextEncoder();

const td = new TextDecoder();

export const aes = (raw) => CR.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function seal(key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    ct = await CR.encrypt({ name: 'AES-GCM', iv }, key, typeof data === 'string' ? te.encode(data) : data);
  return { iv: b64(iv), ct: b64(ct) };
}

export async function unseal(key, box, rawOut) {
  const pt = await CR.decrypt({ name: 'AES-GCM', iv: ub64(box.iv) }, key, ub64(box.ct));
  return rawOut ? new Uint8Array(pt) : td.decode(pt);
}
