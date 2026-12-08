# Arquitectura de Brodi

## Principios

1. **Capas con una sola dirección.** Cada módulo importa solo de capas inferiores. Nada de ciclos entre capas.
2. **La lógica del producto es pura.** Ritmos, proyección, vueltas y geometría no saben que existe un navegador.
   Se prueban con Node y se portan a Swift función por función.
3. **Un sitio para cada cosa.** Leaflet solo en `ui/components/mapview.js`. Supabase solo se crea en `services/backend.js`.
   Las claves, en `config.js`. Los colores, en `styles/tokens.css`.
4. **Las reglas se comprueban solas.** `tests/unit/architecture.test.js` falla si alguien rompe 1, 2 o 3.
5. **Sin compilación mientras no haga falta.** Módulos ES nativos: el repositorio es lo que se sirve.

## Capas

```
main.js                 arranque
└─ ui/                  pantallas, componentes, acciones          (conoce el DOM)
   └─ services/         GPS, sincronización, catálogo, Strava      (conoce la red y los sensores)
      └─ state/         estado guardado, estado en memoria          (conoce localStorage)
         └─ domain/     reglas del producto                         (puro)
            └─ lib/     geometría, formato, cifrado, polyline       (puro, genérico)
               └─ config.js
```

| Capa | Puede usar | No puede usar |
| --- | --- | --- |
| `lib/`, `data/` | nada del proyecto salvo `lib/` | DOM, red, estado |
| `domain/` | `lib/` | DOM, red, estado global |
| `state/` | `domain/`, `lib/`, `config` | red, DOM |
| `services/` | `state/`, `domain/`, `lib/`, `config`, `ports.js` | `ui/` |
| `ui/` | todo lo anterior | — |

### Puertos: cómo habla un servicio con la interfaz

Un servicio a veces necesita avisar ("Meta · 2:58:41") o pedir que se repinte. No importa la interfaz: llama a
`ui.toast()` o `ui.refresh()` de `src/ports.js`, un objeto vacío que la interfaz rellena al arrancar
(`src/ui/ports.js`). Así el grabador funciona igual con otra interfaz (la app nativa) o sin ninguna (los tests).

Puertos actuales: `toast`, `refresh`, `ov`, `openRunner`, `setTab`, `renderCar`.

## Estado

| Dónde | Qué | Vida |
| --- | --- | --- |
| `state/store.js` → `S` | Carrera elegida, objetivos, tu grabación, código, claves, a quién sigues | Se guarda en localStorage con `save()` |
| `state/runtime.js` → `runtime` | Cliente del servidor, corredores visibles, última posición GPS | Solo en memoria |
| `state/races.js` | Recorridos ya preparados para calcular | Memoria + caché local por carrera |
| `ui/views.js` → `views` | Mapas vivos de cada pantalla | Solo en memoria |

`state/selectors.js` junta ambos mundos: `meNow()` (tú como corredor) y `runners()` (tú + los que sigues).
Las pantallas leen de ahí; no leen `S` para pintar corredores.

## El camino de un punto GPS

1. `services/recorder.js · onFix()` recibe la lectura del GPS.
2. En carrera la proyecta sobre el trazado con `lib/geo.js · snap()`; en modo libre suma la distancia al punto anterior.
3. Guarda el punto en `S.me.pings` (`store`) y deja la posición en vivo en `runtime.cur`.
4. `services/sync.js · push()` cifra los puntos nuevos con la clave del corredor y los sube a `pings`.
5. En el teléfono del seguidor, `sync()` los descarga, los descifra y actualiza `runtime.remote`.
6. `ui/app.js · tick()` repinta cada segundo: `domain/runner.js` calcula ritmo, parciales y proyección sobre esos puntos.

## Interfaz

- **Pantallas** (`ui/screens/`): una función `render…()` por pantalla que escribe su HTML. Sin framework.
- **Acciones** (`ui/actions.js`): todo botón lleva `data-act="nombre"`; un único listener busca `ACT[nombre]`.
  Para saber qué hace un botón se busca su `data-act` en ese archivo.
- **Componentes** (`ui/components/`): mapa, hojas, avisos, iconos, piezas pequeñas.
- **Móvil y ordenador** comparten pantallas y lógica. La diferencia está en `styles/desktop.css` y en `ui/env.js · DESK`:
  en ordenador hay un único mapa a pantalla completa (`views.stage`) y las pantallas viven en el panel lateral.

## Estilos

`tokens.css` (variables) → `base.css` → `components.css` → `navigation.css` → `overlays.css` → `screens/*.css` →
`map.css` → `desktop.css`. El orden de carga está en `index.html`. `desktop.css` va el último y solo contiene reglas
bajo `html.desk`.

## Pruebas

| Tipo | Qué cubre | Cómo |
| --- | --- | --- |
| Unitarias | Geometría, polyline, parciales, proyección, vueltas, cajones | `npm test` |
| Arquitectura | Dirección de imports, pureza de `lib`/`domain`, Leaflet y Supabase en su sitio | `npm test` |
| Extremo a extremo | Cuatro perfiles: grabar con GPS simulado, seguir por código, amistad, meta manual, modo libre con vueltas, fin de GPS | `npm run test:e2e` |

La prueba de extremo a extremo usa `tests/e2e/mock-backend.js`, un Supabase de mentira guardado en localStorage,
y perfiles separados con `?p=nombre`. GitHub ejecuta las unitarias en cada subida (`.github/workflows/ci.yml`).

## Privacidad

- Cada corredor tiene una clave AES propia (`S.rk`). Los puntos viajan y se guardan cifrados.
- **Amigos:** la clave se envuelve para cada amigo con ECDH (`services/keys.js · shared`).
- **Con enlace:** la clave se envuelve con una clave derivada del código (PBKDF2).
- **Pública:** la clave va en claro en la fila de la carrera.
- Al dejar de ser amigo de alguien, bajar la visibilidad o regenerar el código, la clave rota (`rotate()`).
- El servidor refuerza lo mismo con políticas de fila (`supabase/schema.sql`).

## Decisiones y deuda conocida

| Tema | Estado | Siguiente paso |
| --- | --- | --- |
| Sin compilación | Elegido: publicar es subir archivos | Pasar a Vite + TypeScript cuando haya más de una persona programando; los módulos ya están separados |
| Caché tras publicar | GitHub Pages guarda archivos 10 min; alguien puede ver mezcla de versiones ese rato | Nombres con huella al introducir compilación |
| Nombres cortos | Mucho código usa `r`, `rn`, `m`, `P` heredados del prototipo | Renombrar por módulos al tocarlos; `domain/types.js` documenta qué es cada cosa |
| Pantallas como cadenas HTML | Simple y rápido; difícil de probar por piezas | Componentes cuando una pantalla pase de ~300 líneas |
| GPS en web | Se pausa con la pantalla bloqueada | App nativa (SwiftUI + CoreLocation) reutilizando `lib/` y `domain/` |
| Sesión anónima | No hay cuenta: perder el navegador es perder la identidad | Inicio de sesión real (Apple / correo) antes de cobrar |

## Camino a producto de pago

1. **Cuentas reales** en `services/backend.js` (Supabase Auth con Apple y correo). El resto de la app no cambia: solo lee `runtime.myId`.
2. **Planes** como tabla `plans` + comprobación en políticas de fila; en cliente, un módulo `services/billing.js` y un `can('feature')` en `state/`.
3. **Organizadores** (enterprise): tabla `events` sobre `races` con dorsales y directorio público; pantalla nueva en `ui/screens/`.
4. **App nativa**: portar `lib/` y `domain/` a Swift usando los tests unitarios como especificación.
5. **Tiempo real**: sustituir el sondeo de 5 s por Supabase Realtime dentro de `services/sync.js`; nadie más se entera.
