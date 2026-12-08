/**
 * Punto de entrada. El orden importa: primero se conectan los puertos, luego arranca la interfaz.
 */
import { NS } from './config.js';
import './ui/ports.js';
import './ui/actions.js';
import { boot } from './ui/app.js';

boot();

if (NS || /[?&]debug\b/.test(location.search)) import('./debug.js');
