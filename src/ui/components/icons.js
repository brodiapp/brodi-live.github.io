/**
 * Iconos SVG.
 */
const svg = (d, x = '') => `<svg class="i" viewBox="0 0 24 24" ${x}>${d}</svg>`;

export const I = {
  chev: '<svg class="chev" viewBox="0 0 9 15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 1.5 7.5 7.5l-6 6"/></svg>',
  up: svg('<path d="M12 15V4M7 9l5-5 5 5M4 20h16"/>'),
  srch: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 'style="width:19px;height:19px"'),
  run: svg(
    '<circle cx="15" cy="4.5" r="2"/><path d="M8 21l3-5.5 3 2.5v4M5.5 11.5 9 8h4.5l2.5 4 3.5 1M12.5 8 11 15.5"/>',
  ),
  ck: '<svg class="ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  ppl: svg(
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  ),
  link: svg(
    '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  ),
  globe: svg(
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/>',
  ),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  share: svg('<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M6 12v7.5A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V12"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'),
  bellOn:
    '<svg class="i" viewBox="0 0 24 24" style="color:var(--acc)"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" fill="currentColor" stroke="currentColor"/></svg>',
  flag: svg('<path d="M5 21V4h11l-2 4 2 4H5"/>'),
  target: svg(
    '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>',
  ),
  free: svg(
    '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5"/>',
  ),
  play: svg('<path d="M7 4.5v15l12-7.5z"/>'),
  pause: svg('<rect x="6.5" y="4.5" width="3.8" height="15" rx="1.2"/><rect x="13.7" y="4.5" width="3.8" height="15" rx="1.2"/>'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/>'),
  heart: svg(
    '<path d="M12 20s-7.5-4.6-7.5-10.1A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
  ),
  cheer: svg(
    '<path d="M9 12.5V6a1.5 1.5 0 0 1 3 0v5m0-6.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.7-2.3l-2.6-3.3a1.6 1.6 0 0 1 2.4-2.1L9 15.5M3.5 3.5 5 5M7.5 1.5l.3 2M1.5 7.5l2 .3"/>',
  ),
  bubble: svg('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z"/>'),
  mic: svg('<rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  tray: svg('<path d="M3.5 13.5 6 5h12l2.5 8.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19z"/><path d="M3.5 13.5H9l1 2h4l1-2h5.5"/>'),
  send: '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  rabbit: svg(
    '<path d="M9 9.5C7.8 6.5 7.6 3.6 8.6 3.3s2.6 2.6 3 6M13 9.3c.6-3 1.9-5.6 2.9-5.3s.6 3.3-.6 6.2"/><path d="M6 16.5c0-3.6 2.7-6.5 6-6.5s6 2.9 6 6.5c0 2.2-1.8 4-4 4h-4c-2.2 0-4-1.8-4-4z"/><circle cx="10" cy="15" r=".7" fill="currentColor"/><circle cx="14" cy="15" r=".7" fill="currentColor"/>',
  ),
  swap: svg('<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>'),
  drop: '<svg viewBox="0 0 12 12"><path d="M6 1.2C7.8 3.6 9.3 5.4 9.3 7.2a3.3 3.3 0 0 1-6.6 0C2.7 5.4 4.2 3.6 6 1.2z" fill="currentColor"/></svg>',
  gel: '<svg viewBox="0 0 12 12"><path d="M4 1.5h4l-.6 2.2 1.1 1V10a1.5 1.5 0 0 1-1.5 1.5h-2A1.5 1.5 0 0 1 3.5 10V4.7l1.1-1z" fill="currentColor"/></svg>',
};
