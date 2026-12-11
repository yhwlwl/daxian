import { loadImageSafe } from './v55AssetManifest';

export const V56A_ASSETS = {
  cabin: {
    bgCold: './assets/v56a/cabin/cabin_bg_cold.webp',
    bgWarm: './assets/v56a/cabin/cabin_bg_warm.webp',
    fallbackCold: './assets/alps/alps_cabin_unlit.jpg',
    fallbackWarm: './assets/alps/alps_cabin_lit.jpg',
    doorExt: './assets/v56a/cabin/cabin_door_ext.webp',
    fallbackDoorExt: './assets/v55/train/train_exterior_night.webp',
    balconyNight: './assets/journey_alps.jpg',
  },
  props: {
    cushion: './assets/v56a/props/prop_cushion.webp',
    teacup: './assets/v56a/props/prop_teacup.webp',
    kettle: './assets/v56a/props/prop_kettle.webp',
    coaster: './assets/v56a/props/prop_coaster.webp',
    snowglobe: './assets/v56a/props/prop_snowglobe.webp',
    ticket: './assets/v56a/props/prop_ticket.webp',
    hat: './assets/v56a/props/prop_hat.webp',
    fallbackTeacup: './assets/v55/props/prop_mulled_wine_cup.webp',
  },
} as const;

export const V56A_SPRITE_COUNTS: Record<string, number> = {
  penguin_cabin: 8,
  rabbit_cabin: 8,
  piggy_cabin: 8,
};

/**
 * Normalized room layout anchors aligned to `cabin_bg_cold.webp` & `cabin_bg_warm.webp` (1440x810).
 * Every coordinate is in [0..1] cabin-image space so portrait pan/zoom and landscape fit stay pixel-locked.
 */
export const CABIN_LAYOUT = {
  fireplace: { x: 0.165, y: 0.565, r: 0.11 },
  hearthSpot: { x: 0.255, y: 0.805 },
  windowRect: { x: 0.342, y: 0.108, w: 0.316, h: 0.388 },
  windowStar: { x: 0.535, y: 0.215 },
  tableTop: { x: 0.505, y: 0.545 },
  chairSpot: { x: 0.365, y: 0.775 },
  rugCenter: { x: 0.48, y: 0.835 },
  piggyCushion: { x: 0.365, y: 0.875 },
  castCenter: { x: 0.50, y: 0.47 },
  daxianCastPos: { x: 0.385, y: 0.845 },
  penguinCastPos: { x: 0.62, y: 0.845 },
  penguinFloatPos: { x: 0.62, y: 0.39 },
  windowObservePos: { x: 0.575, y: 0.78 },
  balconyDoor: { x: 0.925, y: 0.46, w: 0.125, h: 0.56 },
  balconyDoorHandle: { x: 0.888, y: 0.48 },
  balconyStandPenguin: { x: 0.835, y: 0.805 },
  balconyStandDaxian: { x: 0.70, y: 0.83 },
  doorEntry: { x: 0.905, y: 0.815 },
} as const;

export function loadV56AFrames(
  specs: Record<string, number> = V56A_SPRITE_COUNTS
): Record<string, HTMLImageElement[]> {
  const out: Record<string, HTMLImageElement[]> = {};
  for (const [folder, count] of Object.entries(specs)) {
    out[folder] = Array.from({ length: count }, (_, i) => {
      const img = new Image();
      img.src = `./assets/v56a/${folder}/${String(i + 1).padStart(2, '0')}.webp`;
      return img;
    });
  }
  return out;
}

export { loadImageSafe };
