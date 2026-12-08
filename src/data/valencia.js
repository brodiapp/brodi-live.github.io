/**
 * Datos del Maratón Valencia: trazado, cajones, avituallamientos y puntos de interés. Va incluido para funcionar sin conexión.
 */
export const VLC_META = {
  waves: [
    [0, '08:15', '< 2:50'],
    [10200, '08:25', '2:50–2:59'],
    [10800, '08:35', '3:00–3:11'],
    [11520, '08:45', '3:12–3:19'],
    [12000, '08:55', '3:20–3:31'],
    [12720, '09:05', '3:32–3:42'],
    [13380, '09:15', '3:43–3:55'],
    [14160, '09:25', '3:56–4:09'],
    [15000, '09:35', '4:10 o más'],
  ],
  aid: [
    [5.5, 0],
    [10, 0],
    [14.5, 0],
    [18.7, 0],
    [23, 1],
    [28.3, 1],
    [33.1, 1],
    [37.1, 1],
    [40.4, 1],
  ],
  gel: [16.2, 25.8, 34],
  poi: [
    [3, 'Puerto'],
    [8, 'Blasco Ibáñez'],
    [13, 'Viveros'],
    [15, 'Mestalla'],
    [21.0975, 'Media · Cabanyal'],
    [25, 'Plaza de Zaragoza'],
    [30, 'Poeta Querol'],
    [35, 'Av. Tres Cruces'],
    [40, 'Porta de la Mar'],
  ],
  cut: { km: 25, clock: '12:57', limit: '5 h 30 min' },
  start: '08:15',
};

export const VLC_POLY =
  '{oyoFdgdAmLiE[wAq@aA}A@w@r@}GqBt@{F~C{P|CuQvCeS|AmL|@yPY}JwAyKqBq@m@]gE_F{E{FoAqEMgAs@yA]oFMwHSmCsDa@qGYgCd@wEh@[n@a@KiG^eLAuMCqF^EvBYt@uA~LmD|QaBnFa@`AJ~As@vDsDnRsDpRuDnRsDpRsDnRp@TlBkKfDcQf@KpMpE|LxDvChAJdBuCdOcBnFYdAe@pFaBfHq@ZmCo@eG_CyFqEcF}HqCVoNEqNxBcFxAe@jAw@@cAWoL`IaHvEyH~FEpBjAdElDpHdCvDnAxBlDlGdBlA`@L~@eF~GyAjKjEpHxCjGzBjLrEvKbE`I|BbDWn@GnL{InLyIhG{EpFsE~@m@`BiEgAsC}B{CwH}CuKiEcJeDyCiBSYvAuHdAmERiAnBoL`CkKv@eBnCoMvDwRzCgOpBiKyEbJmDlQoDlQeDzLiMkEiMmEq@mLjBgJhDiQ|CiPpBkKr@w@AwAxBqM~CiP|@m@`MbAdNhAdLz@rL~@rMdAr@^`CdEzIfKrA`AmBvJmC~M{ArHyBbLyDrR{DrRyDnRyDnRyDlRlLpEvFrB]pCsFXcM|EmFvEkDt@WXgDrBgLxIgLvIwJnHm@n@oBbEsDdHmE~IyB|BaDzGqEhHkDvH_AdC]~KX~K\\xBpDxKvCmBzBcCq@oA_B_HWiC~AiK~EaLbCwHpEsLtEgIjG_FtFInBH`Eh@gArLkAxKdCRrDKpGc@^`BrA~FnBKP~CaBvJnBrAtD`CYxEoG~KgBdGyAxEkJdGsMdImHnFiM|IkM|IHlCxBnG|ElOjCzHh@jISdPPtJr@xEnJoAhJ_ApH}@~BCtKk@rF`AdIz@zJ{@fJi@|@ArF{AbJsE~IwE?cDuBiCoGaHyFwGoE_FwGsHgF_GgFwFeDsBdByQjB_RvBsRZsGyA_CeGmE{CsBnAaI\\kDbBsJDoAc@gB_BsC}BsDaEuGcE}FsGiH@u@M{AxCiI`BuETk@~IkFrBgA|GsD`HwDpJ_DhGiBvJmG~BwBbAmF~@aDjBaGlCiF';

export const VLC_ROW = {
  id: 'vlc',
  name: 'Maratón Valencia',
  city: 'Valencia',
  country: 'ES',
  kind: 'marathon',
  dist_m: 42195,
  date: '2026-12-06',
  meta: { last: '2026-12-06' },
};
