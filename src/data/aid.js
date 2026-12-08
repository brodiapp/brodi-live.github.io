/**
 * Avituallamientos y cortes OFICIALES por carrera. Nada estimado: cada carrera lleva su fuente.
 * Si una carrera no está aquí, la app no enseña avituallamientos (mejor nada que algo inventado).
 *
 * - `total`: distancia oficial (km) con la que la organización da los puntos; en el mapa se colocan
 *   en proporción a la longitud del recorrido cargado (`km / total * longitud`).
 * - `pts`: [km, nombre] de cada avituallamiento, en orden. La meta no va aquí.
 * - `waves`: una por hora de salida, con el corte (tiempo desde la salida, "h:mm:ss") de cada punto
 *   en el mismo orden que `pts`, más el de meta al final. Sin `waves` = sin cortes intermedios publicados.
 * - `ed`: edición a la que corresponden los datos.
 * - `startAt`: [lat, lon] de la salida oficial, para orientar el recorrido si viene al revés.
 */
export const AID = {
  'cdc-185': {
    src: 'https://www.trailmenorca.es/carreras/tmcdc-185-km/',
    ed: '2027',
    total: 185.1,
    pts: [
      [16.5, 'Son Morell'],
      [32, 'El Pilar'],
      [43.3, 'Binimel·là'],
      [53, 'Platges de Fornells'],
      [65.8, "Arenal d'en Castell"],
      [77, 'Favàritx'],
      [85.3, 'Es Grau'],
      [100.4, 'Es Castell'],
      [115, 'Binibèquer'],
      [129.6, 'Cala en Porter'],
      [144.3, 'Sant Tomàs'],
      [155.5, 'Cala Galdana'],
      [165.2, 'Son Saura'],
      [173, "Cala'n Bosch"],
    ],
    waves: [
      {
        start: '08:30',
        cut: ['2:57:23', '6:05:20', '8:39:36', '10:44:50', '13:20:34', '15:36:50', '17:24:55', '21:11:44', '24:30:05', '27:41:02', '30:51:51', '33:15:35', '35:25:34', '37:14:35', '40:00:08'],
      },
      {
        start: '15:30',
        cut: ['2:36:45', '5:10:24', '7:16:36', '9:03:15', '11:08:58', '13:05:24', '14:38:35', '17:17:28', '19:57:55', '22:45:07', '25:29:35', '27:51:38', '29:44:10', '31:19:56', '33:31:25'],
      },
    ],
  },
  'cdc-100': {
    src: 'https://www.trailmenorca.es/carreras/tmcn-100-km/',
    /* sale de Maó: si el recorrido cargado empieza en Ciutadella, se le da la vuelta */
    startAt: [39.888, 4.265],
    ed: '2027',
    total: 97.8,
    pts: [
      [10.8, 'Es Grau'],
      [20.4, 'Favàritx'],
      [31.9, "Arenal d'en Castell"],
      [43.8, 'Platges de Fornells'],
      [54.3, 'Binimel·là'],
      [65.5, 'El Pilar'],
      [78.3, 'Cala Morell'],
      [91.8, "Pont d'en Gil"],
    ],
    waves: [{ start: '01:00', cut: ['1:51:36', '3:41:00', '5:53:34', '8:16:24', '10:51:36', '14:00:35', '17:04:25', '20:11:46', '21:30:58'] }],
  },
  'cdc-85': {
    src: 'https://www.trailmenorca.es/carreras/tmcs-85-km/',
    ed: '2027',
    total: 84.7,
    pts: [
      [14.6, 'Binibèquer'],
      [29.2, 'Cala en Porter'],
      [43.9, 'Sant Tomàs'],
      [55.1, 'Cala Galdana'],
      [64.8, 'Son Saura'],
      [72.6, "Cala'n Bosch"],
    ],
    waves: [{ start: '06:30', cut: ['2:18:42', '5:16:20', '8:21:11', '11:37:56', '13:40:48', '15:19:36', '17:59:55'] }],
  },
  'bcn-marato': {
    src: 'https://www.zurichmaratobarcelona.es/en/?p=1589',
    ed: '2026',
    total: 42.195,
    pts: [5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 37.5, 40].map((k) => [k, 'Km ' + String(k).replace('.', ',')]),
  },
  'mad-maraton': {
    src: 'https://rocknrollmadridrun.com/reglamento/',
    ed: '2026',
    total: 42.195,
    pts: [5, 10.5, 16, 20, 25, 29, 32, 35.8, 38, 40].map((k) => [k, 'Km ' + String(k).replace('.', ',')]),
  },
  'sev-maraton': {
    src: 'https://satutelagrid.blob.core.windows.net/web/files/zms-Guia-Corredor-2026.pdf',
    ed: '2026',
    total: 42.195,
    pts: [5, 7, 9.2, 11.5, 15.7, 17.6, 20.4, 23.3, 25.3, 27.5, 29.7, 32.7, 34.4, 37.2, 40.3].map((k) => [k, 'Km ' + String(k).replace('.', ',')]),
  },
  'mlg-maraton': {
    src: 'https://www.generalimaratonmalaga.com/regulations-marathon-malaga/',
    ed: '2026',
    total: 42.195,
    pts: [5, 10, 15, 18, 21, 25, 27.5, 30, 32.5, 35, 37.5, 40].map((k) => [k, 'Km ' + String(k).replace('.', ',')]),
  },
  'mlg-media-dic': {
    src: 'https://www.generalimaratonmalaga.com/?p=76',
    ed: '2026',
    total: 21.097,
    pts: [5, 10, 15, 18].map((k) => [k, 'Km ' + k]),
  },
};
