import windowRect from './v55WindowRect.json';

export const V55_ASSETS = {
  market: {
    streetBg: './assets/v55/market/market_street_bg.webp',
    counterFg: './assets/v55/market/market_counter_fg.webp',
    eavesFg: './assets/v55/market/market_eaves_fg.webp',
  },
  train: {
    platformBoard: './assets/v55/train/train_platform_board.webp',
    cabinLit: './assets/v55/train/train_cabin_lit.webp',
    cabinDark: './assets/v55/train/train_cabin_dark.webp',
    tableFg: './assets/v55/train/train_table_fg.webp',
    windowSash: './assets/v55/train/train_window_sash.webp',
    bgFarPeaks: './assets/v55/train/train_bg_far_peaks.webp',
    midTown: './assets/v55/train/train_mid_town.webp',
    midViaduct: './assets/v55/train/train_mid_viaduct.webp',
    midAlps: './assets/v55/train/train_mid_alps.webp',
    tunnelMouth: './assets/v55/train/train_tunnel_mouth.webp',
    fgTrees: './assets/v55/train/train_fg_trees.webp',
    exteriorNight: './assets/v55/train/train_exterior_night.webp',
  },
  props: {
    cashFront: './assets/v55/props/prop_vulgar_cash_front.webp',
    cashBack: './assets/v55/props/prop_vulgar_cash_back.webp',
    wineKettle: './assets/v55/props/prop_wine_kettle.webp',
    mulledWineCup: './assets/v55/props/prop_mulled_wine_cup.webp',
    cakeBox: './assets/v55/props/prop_cake_box.webp',
    cupCoaster: './assets/v55/props/prop_cup_coaster.webp',
    talismanSwissOverlay: './assets/v55/props/prop_talisman_swiss_overlay.webp',
    londonTicket: './assets/v55/props/prop_london_ticket.webp',
  },
  fallback: {
    marketBg: './assets/swiss/swiss_market_pano.jpg',
    trainBg: './assets/swiss/swiss_train_window_bg.jpg',
    trainCar: './assets/swiss/swiss_train_car.png',
    alpsNight: './assets/journey_alps.jpg',
    cakeWhole: './assets/alps/cake_whole.png',
    piggyRed: './assets/prop_piggy_red.png',
  },
} as const;

export const TRAIN_WINDOW_RECT: { x: number; y: number; w: number; h: number } = windowRect;

/** Normalized anchors within the continuous Swiss Market scene */
export const MARKET_LAYOUT = {
  /** Across-street stall pan coordinates (-1..+1) and world X ratios inside streetBg */
  stalls: {
    sausage: { pan: -0.92, xNorm: 0.185, yNorm: 0.495 },
    scarf: { pan: 0.0, xNorm: 0.465, yNorm: 0.495 },
    nutcracker: { pan: 0.85, xNorm: 0.72, yNorm: 0.495 },
  },
  stationArchXNorm: 0.92,
  counterLineYRatio: 0.675,
  heroBaselineRatio: 0.865,
} as const;

/** Normalized anchors inside the fixed-camera Snow Country Train cabin */
export const TRAIN_LAYOUT = {
  daxianSeat: { x: 0.215, y: 0.82 },
  penguinSeat: { x: 0.785, y: 0.82 },
  tableCenter: { x: 0.50, y: 0.74 },
  cupDaxian: { x: 0.365, y: 0.675 },
  cupPenguin: { x: 0.635, y: 0.675 },
  cakeBox: { x: 0.50, y: 0.66 },
  lightSwitch: { x: 0.833, y: 0.332 },
  heaterVent: { x: 0.785, y: 0.885 },
  ticketTable: { x: 0.435, y: 0.71 },
} as const;

export function loadV55Frames(
  specs: Record<string, number>
): Record<string, HTMLImageElement[]> {
  const out: Record<string, HTMLImageElement[]> = {};
  for (const [folder, count] of Object.entries(specs)) {
    out[folder] = Array.from({ length: count }, (_, i) => {
      const img = new Image();
      img.src = `./assets/v55/${folder}/${String(i + 1).padStart(2, '0')}.webp`;
      return img;
    });
  }
  return out;
}

export function loadImageSafe(primarySrc: string, fallbackSrc?: string): HTMLImageElement {
  const img = new Image();
  if (fallbackSrc) {
    img.addEventListener(
      'error',
      () => {
        if (img.dataset.fellBack === '1') return;
        img.dataset.fellBack = '1';
        img.src = fallbackSrc;
      },
      { once: true }
    );
  }
  img.src = primarySrc;
  return img;
}
