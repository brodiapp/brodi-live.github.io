/**
 * Claves del usuario: identidad ECDH, claves compartidas con amigos y claves derivadas del código.
 */
import { CR, newKey, te } from '../lib/crypto.js';
import { S, save } from '../state/store.js';

let ID = null;

const CK = {};

const HC = {};

const SK = {};

export async function idKeys() {
  if (ID) return ID;
  if (S.id) {
    try {
      ID = {
        priv: await CR.importKey('jwk', S.id.priv, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']),
        pub: S.id.pub,
      };
      return ID;
    } catch (e) {}
  }
  const kp = await CR.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']),
    pj = await CR.exportKey('jwk', kp.publicKey);
  S.id = { priv: await CR.exportKey('jwk', kp.privateKey), pub: { kty: 'EC', crv: 'P-256', x: pj.x, y: pj.y } };
  save();
  ID = { priv: kp.privateKey, pub: S.id.pub };
  return ID;
}

export async function shared(pub) {
  const k = pub.x + pub.y;
  if (SK[k]) return SK[k];
  const pk = await CR.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const { priv } = await idKeys();
  return (SK[k] = await CR.deriveKey({ name: 'ECDH', public: pk }, priv, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]));
}

export async function codeHash(code) {
  if (HC[code]) return HC[code];
  const d = await CR.digest('SHA-256', te.encode('paso:' + code));
  return (HC[code] = [...new Uint8Array(d)]
    .slice(0, 10)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(''));
}

export async function codeKey(code) {
  if (CK[code]) return CK[code];
  const h = await codeHash(code),
    base = await CR.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveKey']);
  return (CK[code] = await CR.deriveKey(
    { name: 'PBKDF2', salt: te.encode('paso:' + h), iterations: 150000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  ));
}

export const rotate = () => {
  S.rk = newKey();
  S.rekey = true;
  S.sentSeq = 0;
  save();
};
