/**
 * Configuración: claves públicas, URLs e intervalos. Es el único sitio donde viven estos valores.
 */
export const NS = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('p') || '' : '';

export const LSK = 'brodi.v2' + (NS ? '.' + NS : '');

export const SB_URL = 'https://iaoxpaaotgpnopknfxrg.supabase.co';

export const SB_KEY = 'sb_publishable_SFI6_evNSzY-pKPc_hwTZA_LF71AZSb';

export const STRAVA_ID = '304865';

export const LINK = 'https://brodiapp.github.io/';

export const SIM = 20;

export const INTV = 10;

export const SIMSTEP = 30;

export const REDIR = () => location.origin + location.pathname;

/** Estilos de mapa de OpenFreeMap: gratis, sin clave y sin límite de uso. */
export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
