/**
 * Entorno de la interfaz: ¿móvil u ordenador?
 */
export const DESK = matchMedia('(min-width:900px)').matches;

document.documentElement.classList.toggle('desk', DESK);
