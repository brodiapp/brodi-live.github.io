# Brodi · instrucciones para Claude

- Idioma del producto y de los textos: español. Interfaz iOS nativa (HIG), paleta de Claude, naranja #D97757 solo para la acción principal.
- Nada de datos ni perfiles inventados en la app.
- Arquitectura en `docs/ARCHITECTURE.md`. Regla clave: cada capa importa solo de las de debajo; `npm test` lo comprueba.
- Se trabaja en `src/` y `styles/`. `index.html` es generado: tras cualquier cambio, `npm run build` y subir `index.html` junto al código.
- Antes de publicar: `npm test` y la prueba de extremo a extremo (`tests/e2e/flow.py`) sin errores.
- Mapas: MapLibre + OpenFreeMap (sin clave). Solo `src/ui/components/mapview.js` toca la librería de mapas.
