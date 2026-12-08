/**
 * Conecta los puertos de `ports.js` con la interfaz real. Se importa una vez, desde `main.js`.
 */
import { ui } from '../ports.js';
import { openRunner } from './screens/tracker.js';
import { ov, toast } from './components/overlay.js';
import { banner } from './flows/messages.js';
import { refresh, setTab } from './app.js';
import { renderCar } from './screens/races.js';

Object.assign(ui, { banner, openRunner, ov, refresh, renderCar, setTab, toast });
