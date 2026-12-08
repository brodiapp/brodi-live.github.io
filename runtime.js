/**
 * Estado en memoria que no se guarda: sesión con el servidor, corredores seguidos y última posición GPS.
 */
export const runtime = {
  /** Cliente de Supabase (o el simulado en pruebas). */
  sb: null,
  /** Id del usuario en el servidor. */
  myId: null,
  /** ¿Ha respondido el servidor en el último intento? */
  online: false,
  /** Corredores que puedes ver, por id. */
  remote: {},
  /** Corredores que comparten solo con amigos y aún no te han aceptado. */
  locked: [],
  /** Solicitudes de amistad recibidas, por id. */
  reqs: {},
  /** Posición en vivo entre dos puntos guardados. */
  cur: null,
  /** Última lectura del GPS. */
  lastFix: null,
};
