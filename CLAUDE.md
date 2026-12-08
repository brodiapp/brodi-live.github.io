# Brodi · instrucciones para Claude

- Idioma del producto y de los textos: español. Interfaz iOS nativa (HIG), paleta de Claude, naranja #D97757 solo para la acción principal.
- Nada de datos ni perfiles inventados en la app.
- **Cero texto explicativo.** Prohibido cualquier frase que explique, anime o describa la app: subtítulos tipo «Tu ruta, ritmos y amigos…», pistas tipo «Si estás en una carrera, Brodi la detecta por GPS», pies de lista tipo «Toca un mensaje para…», segundas líneas en estados vacíos, leyendas de gráficos. Solo etiquetas de 1–4 palabras, cifras y botones. Si un control necesita explicación, el control está mal diseñado: se rediseña, no se explica. Estados vacíos: solo el título en negrita. Antes de publicar, buscar frases largas en `src/ui` y quitarlas.
- Arquitectura en `docs/ARCHITECTURE.md`. Regla clave: cada capa importa solo de las de debajo; `npm test` lo comprueba.
- Se trabaja en `src/` y `styles/`. `index.html` es generado: tras cualquier cambio, `npm run build` y subir `index.html` junto al código.
- Antes de publicar: `npm test` y la prueba de extremo a extremo (`tests/e2e/flow.py`) sin errores.
- Mapas: MapLibre + OpenFreeMap (sin clave). Solo `src/ui/components/mapview.js` toca la librería de mapas.
