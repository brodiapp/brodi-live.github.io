/**
 * Puertos: lo que las capas de abajo necesitan de la interfaz.
 *
 * Los servicios (grabación, sincronización, catálogo) no importan nunca la interfaz.
 * Cuando necesitan avisar al usuario o repintar llaman a `ui.toast()`, `ui.refresh()`…
 * y es la interfaz la que rellena este objeto al arrancar (ver `ui/ports.js`).
 * Así los servicios se pueden probar sin navegador y reutilizar en la app nativa.
 */
export const ui = {
  banner: () => {},
  openRunner: () => {},
  ov: () => {},
  refresh: () => {},
  renderCar: () => {},
  setTab: () => {},
  toast: () => {},
};
