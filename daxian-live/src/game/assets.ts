import { ActiveCallerState } from '../types';

/**
 * Centralized V4.0 visual asset registry.
 *
 * All 32 approved V4.0 Pixar-3D scenes, caller portraits & reveals,
 * sliced transparent sprites (LA props, 9 Snowglobe parts, 9 Tree Ornaments,
 * 9 Alpine Wildflowers, Steam Train, Christmas Cake), plus swappable
 * Tan Daoyou placeholder live here for single-line maintenance.
 */
export const ASSETS = {
  daxian: {
    avatar: './assets/daxian_avatar.jpg',
    traveler: './assets/daxian_traveler.png',
  },
  tan: {
    /** Study portrait for general calls & coffee-mug blind reveal. */
    studyPortrait: './assets/tan_placeholder.jpg',
    /** 4 pixel-matched Tan blind-test reveal illustrations. */
    blindReveals: {
      sweet_potato: './assets/callers/tan_blind_sweet_potato.jpg',
      spin_pen: './assets/callers/tan_blind_spin_pen.jpg',
      milk_tea: './assets/callers/tan_blind_milk_tea.jpg',
      coffee_mug: './assets/tan_placeholder.jpg',
    },
    /** Optional 2.5D exploration sprite once finalized. */
    travelerSprite: null as string | null,
  },
  callers: {
    fish: {
      red: './assets/callers/fish_red.jpg',
      white: './assets/callers/fish_white.jpg',
      green: './assets/callers/fish_green.jpg',
      blue: './assets/callers/fish_blue.jpg',
    },
    skeptic: {
      closed: './assets/callers/skeptic_closed.jpg',
      coffee_potato: './assets/callers/skeptic_reveal_coffee.jpg',
      mulled_wine: './assets/callers/skeptic_reveal_wine.jpg',
      luosifen: './assets/callers/skeptic_reveal_luosifen.jpg',
      cat_figure: './assets/callers/skeptic_reveal_cat.jpg',
      candy_tin: './assets/callers/skeptic_reveal_candy.jpg',
      empty: './assets/callers/skeptic_reveal_empty.jpg',
    },
    bicker: {
      dorm: './assets/callers/bicker_dorm.jpg',
      roommateCam: './assets/callers/bicker_roommate_cam.jpg',
      roommate: './assets/callers/bicker_reveal_roommate.jpg',
      self: './assets/callers/bicker_reveal_self.jpg',
      cat: './assets/callers/bicker_reveal_cat.jpg',
    },
    worker: './assets/callers/worker_office.jpg',
    traveler: './assets/callers/traveler_window.jpg',
    veteran: './assets/callers/veteran_fan.jpg',
    gift_box: './assets/callers/worker_office.jpg',
    choice_divine: './assets/callers/traveler_window.jpg',
    reverse_quiz: './assets/callers/veteran_fan.jpg',
  },
  world: {
    laBoardwalkPano: './assets/la/la_boardwalk_pano.jpg',
    laFallback: './assets/journey_la.jpg',
    laSunsets: {
      peach: './assets/la/la_sunset_peach.jpg',
      gold: './assets/la/la_sunset_gold.jpg',
      violet: './assets/la/la_sunset_violet.jpg',
    },
    laProps: {
      seagull: './assets/la/prop_seagull.png',
      balloon: './assets/la/prop_balloon.png',
      signpost: './assets/la/prop_signpost.png',
      hoofprints: './assets/la/prop_hoofprints.png',
    },
    londonFallback: './assets/journey_london.jpg',
    swissMarketPano: './assets/swiss/swiss_market_pano.jpg',
    swissFallback: './assets/journey_swiss_town.jpg',
    swissTrainWindowBg: './assets/swiss/swiss_train_window_bg.jpg',
    swissTrainCar: './assets/swiss/swiss_train_car.png',
    snowglobeParts: {
      bases: {
        walnut: './assets/swiss/sg_base_walnut.png',
        brass: './assets/swiss/sg_base_brass.png',
        ice: './assets/swiss/sg_base_ice.png',
      },
      scenes: {
        chalet: './assets/swiss/sg_scene_chalet.png',
        tree: './assets/swiss/sg_scene_tree.png',
        peak: './assets/swiss/sg_scene_peak.png',
      },
      figures: {
        red_piggy: './assets/swiss/sg_fig_red_piggy.png',
        lemon_piggy: './assets/swiss/sg_fig_lemon_piggy.png',
        snowman: './assets/swiss/sg_fig_snowman.png',
      },
    },
    alpsCabinUnlit: './assets/alps/alps_cabin_unlit.jpg',
    alpsCabinLit: './assets/alps/alps_cabin_lit.jpg',
    alpsNight: './assets/journey_alps.jpg',
    alpsBloom: './assets/journey_alps_bloom.jpg',
    cakeWhole: './assets/alps/cake_whole.png',
    ornaments: {
      red_piggy: './assets/fx/orn_red_piggy.png',
      lemon_piggy: './assets/fx/orn_lemon_piggy.png',
      rocket: './assets/fx/orn_rocket.png',
      cake: './assets/fx/orn_cake.png',
      snowglobe: './assets/fx/orn_snowglobe.png',
      talisman: './assets/fx/orn_talisman.png',
      postcard: './assets/fx/orn_postcard.png',
      orange: './assets/fx/orn_orange.png',
      cabin: './assets/fx/orn_cabin.png',
    },
    alpineFlowers: [
      './assets/fx/flower_edelweiss.png',
      './assets/fx/flower_buttercup.png',
      './assets/fx/flower_crocus.png',
      './assets/fx/flower_wildrose.png',
      './assets/fx/flower_gentian.png',
      './assets/fx/flower_snowdrop.png',
      './assets/fx/flower_forgetmenot.png',
      './assets/fx/flower_clover.png',
    ],
    alpinePetals: './assets/fx/flower_petals.png',
  },
} as const;

/**
 * Resolves the best available illustrated portrait/scene URL for the active caller
 * (returns null only if an unknown caller has no art slot).
 */
export function resolveCallerArtUrl(caller: ActiveCallerState | null): string | null {
  if (!caller) return null;

  if (caller.id === 'tan_blind_test' && caller.tanBlindSecret) {
    if (caller.secretRevealed) {
      return ASSETS.tan.blindReveals[caller.tanBlindSecret.photoKey] || ASSETS.tan.studyPortrait;
    }
    return ASSETS.tan.studyPortrait;
  }

  if (caller.id === 'tandaoyou' || caller.id === 'tan_piggy_duel' || caller.id === 'tan_blind_test') {
    return ASSETS.tan.studyPortrait;
  }

  if (caller.id === 'fish' && caller.fishSecret) {
    return ASSETS.callers.fish[caller.fishSecret.colorCanon] || null;
  }

  if (caller.id === 'skeptic' && caller.skepticSecret) {
    if (caller.secretRevealed) {
      return ASSETS.callers.skeptic[caller.skepticSecret.canon] || ASSETS.callers.skeptic.closed;
    }
    return ASSETS.callers.skeptic.closed;
  }

  if (caller.id === 'bicker' && caller.bickerSecret) {
    if (caller.secretRevealed) {
      return ASSETS.callers.bicker[caller.bickerSecret.culprit] || ASSETS.callers.bicker.dorm;
    }
    return ASSETS.callers.bicker.dorm;
  }

  if (caller.id === 'worker') return ASSETS.callers.worker;
  if (caller.id === 'traveler') return ASSETS.callers.traveler;
  if (caller.id === 'veteran') return ASSETS.callers.veteran;
  if (caller.id === 'gift_box') return ASSETS.callers.gift_box;
  if (caller.id === 'choice_divine') return ASSETS.callers.choice_divine;
  if (caller.id === 'reverse_quiz') return ASSETS.callers.reverse_quiz;

  return null;
}
