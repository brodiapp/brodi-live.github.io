/**
 * Codificación de trazados en formato polyline (el que se guarda en la tabla `races`).
 */
export function decPoly(s) {
  let i = 0,
    la = 0,
    ln = 0;
  const o = [];
  while (i < s.length) {
    for (const w of [0, 1]) {
      let b,
        sh = 0,
        r = 0;
      do {
        b = s.charCodeAt(i++) - 63;
        r |= (b & 31) << sh;
        sh += 5;
      } while (b >= 32 && i < s.length + 1);
      const v = r & 1 ? ~(r >> 1) : r >> 1;
      if (w) ln += v;
      else la += v;
    }
    o.push([la / 1e5, ln / 1e5]);
  }
  return o;
}

export function encPoly(pts) {
  let o = '',
    pla = 0,
    plo = 0;
  const e = (v) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    let s = '';
    while (v >= 32) {
      s += String.fromCharCode((32 | (v & 31)) + 63);
      v >>= 5;
    }
    return s + String.fromCharCode(v + 63);
  };
  for (const p of pts) {
    const la = Math.round(p[0] * 1e5),
      lo = Math.round(p[1] * 1e5);
    o += e(la - pla) + e(lo - plo);
    pla = la;
    plo = lo;
  }
  return o;
}
