/**
 * Conecta los puertos de `ports.js` con la interfaz real. Se importa una vez, desde `main.js`.
 */
import { ui } from '../ports.js';
import { openRunner } from './screens/tracker.js';
import { ov, toast } from './components/overlay.js';
import { refresh, setTab } from './app.js';
import { renderCar } from './screens/races.js';

Object.assign(ui, { openRunner, ov, refresh, renderCar, setTab, toast });
