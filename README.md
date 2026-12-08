# Brodi

Sigue carreras en vivo: posición sobre el mapa, ritmos, proyección de meta y hora de paso por cada punto.
Web: https://brodiapp.github.io

## Cómo está montado

- **Código por módulos, publicación en un archivo.** Se trabaja en `src/` y `styles/`. `npm run build` los empaqueta en
  `index.html`, que es lo único que sirve GitHub Pages. `index.html` no se edita a mano.
- **Desarrollo sin compilar.** `app.html` carga los mismos módulos sueltos: se abre con `npm start` y se recarga al guardar.
- **Servidor:** Supabase (base de datos, sesión anónima, función `strava`). Esquema en `supabase/`.
- **Mapas:** MapLibre GL con OpenFreeMap (datos de OpenStreetMap): vectoriales, gratis y sin clave. Copia local en `vendor/`.

## Carpetas

| Carpeta | Qué hay |
| --- | --- |
| `src/config.js` | Claves públicas, URLs e intervalos |
| `src/lib/` | Utilidades puras: geometría, formato, cifrado, polyline |
| `src/domain/` | Reglas del producto sin navegador: ritmos, proyección, vueltas, recorridos |
| `src/state/` | Estado guardado (`store`), estado en memoria (`runtime`) y lecturas derivadas |
| `src/services/` | Grabación GPS, sincronización, catálogo, amigos, Strava |
| `src/ui/` | Pantallas, componentes, hojas y acciones |
| `styles/` | Un archivo por zona; `tokens.css` son los colores y tipografías |
| `tests/unit/` | Tests de la lógica y de las reglas de arquitectura (`npm test`) |
| `tests/e2e/` | Carrera completa con cuatro perfiles en un navegador real |
| `supabase/` | Esquema SQL y función de servidor |
| `docs/` | Arquitectura y decisiones |

La regla que lo sostiene todo: **cada capa solo importa de las que tiene debajo**
(`config → lib → domain → state → services → ui`). Hay un test que falla si se rompe.
Detalle en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Trabajar en local

```bash
npm start          # sirve la app en http://localhost:8766 (app.html = módulos sueltos, index.html = empaquetada)
npm run build      # regenera index.html; hay que hacerlo antes de publicar
npm test           # tests unitarios y de arquitectura (Node 20 o superior, sin dependencias)
npm run test:e2e   # prueba de extremo a extremo (necesita Python, Playwright y Chrome; la app servida en :8766)
```

Perfiles de prueba: `?p=ana` abre la app con datos separados, para simular varias personas en un mismo navegador.
Con `?p=` o `?debug` todos los módulos quedan accesibles en la consola como `__brodi`.

## Dónde tocar

| Quiero… | Archivo |
| --- | --- |
| Cambiar un color o tipografía | `styles/tokens.css` |
| Cambiar lo que hace un botón | `src/ui/actions.js` (busca su `data-act`) |
| Cambiar una pantalla | `src/ui/screens/<pantalla>.js` y `styles/screens/<pantalla>.css` |
| Cambiar cómo se calcula la proyección | `src/domain/runner.js` + su test |
| Cambiar la lógica de salida, meta o GPS | `src/services/recorder.js` |
| Añadir una tabla o columna | `supabase/schema.sql` y el servicio que la use |
| Cambiar la interfaz de ordenador | `styles/desktop.css` |
