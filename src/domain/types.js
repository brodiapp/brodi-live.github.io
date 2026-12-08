/**
 * Modelo de datos. Este archivo solo contiene tipos (JSDoc): no se importa en ejecución.
 * Es la referencia para portar la lógica a Swift.
 *
 * @typedef {Object} Ping          Un punto guardado de una carrera.
 * @property {number} t            Segundos desde la salida.
 * @property {number} d            Metros recorridos (sobre el trazado en carrera; acumulados en modo libre).
 * @property {number} [la]         Latitud. Solo en modo libre.
 * @property {number} [lo]         Longitud. Solo en modo libre.
 *
 * @typedef {Object} Runner        Un corredor tal como lo usa la interfaz (tú o alguien a quien sigues).
 * @property {string} id           'me' o el id del usuario en el servidor.
 * @property {string} name
 * @property {string} raceId       Id de la carrera, o 'free' en modo libre.
 * @property {boolean} free
 * @property {number} goal         Tiempo objetivo en segundos.
 * @property {'even'|'neg'} strat  Estrategia de ritmo: constante o de menos a más.
 * @property {Ping[]} pings
 * @property {number} start        Hora de salida (ms desde época).
 * @property {number} speed        1 en real; 20 en prueba simulada.
 * @property {boolean} pre         En cajón: aún no ha cruzado la salida.
 * @property {boolean} done        Ha terminado.
 * @property {boolean} [dnf]       Paró antes de la meta.
 * @property {boolean} [sim]       Es una prueba simulada.
 * @property {'friends'|'link'|'public'} vis  Quién puede verle.
 *
 * @typedef {Object} Race          Un recorrido preparado para calcular.
 * @property {string} id
 * @property {string} name
 * @property {string} city
 * @property {'marathon'|'half'|'10k'|'ultra'|'other'|'free'} kind
 * @property {[number, number][]} pts   Trazado: pares [latitud, longitud].
 * @property {number[]} cum        Metros acumulados en cada punto del trazado.
 * @property {number} len          Longitud total en metros.
 * @property {number|null} date    Hora de salida (ms desde época) si se conoce.
 * @property {[number, string, string][]} [waves]  Cajones: [objetivo mínimo en s, hora 'HH:MM', etiqueta].
 * @property {[number, number][]} [aid]            Avituallamientos: [km, tipo].
 * @property {[number, string][]} [poi]            Puntos de interés: [km, nombre].
 *
 * @typedef {Object} RaceRow       Una fila de la tabla `races` del servidor.
 * @property {string} id
 * @property {string} name
 * @property {string} city
 * @property {string} country
 * @property {string} kind
 * @property {number} dist_m
 * @property {string|null} date    'AAAA-MM-DD'.
 * @property {string} [poly]       Trazado en polyline; se pide solo al abrir la carrera.
 * @property {Object} meta
 *
 * @typedef {Object} Projection    Resultado de `proj()`.
 * @property {number} p            Ritmo previsto de aquí a meta (s/m).
 * @property {number} fin          Tiempo final estimado (s).
 * @property {number} lo           Estimación optimista (s).
 * @property {number} hi           Estimación pesimista (s).
 * @property {(d: number) => number|null} eta  Segundo de carrera en que pasará por el metro `d`.
 */
export {};
