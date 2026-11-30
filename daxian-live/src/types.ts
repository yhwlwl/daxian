export type DaxianMood =
  | 'idle'
  | 'divine'
  | 'laugh'
  | 'shock'
  | 'smug'
  | 'greedy'
  | 'dizzy'
  | 'celebrate';

export type WindowScene =
  | 'rain'
  | 'clearing'
  | 'snow'
  | 'la_sunset'
  | 'london_lights'
  | 'alps_finale';

export type SignMode = 0 | 1 | 2; // 0: 不准不要钱, 1: 俗钱退散, 2: 仙家也要吃饭

export type GiftType =
  | 'rocket'
  | 'koi'
  | 'ingot'
  | 'piggy_balloon'
  | 'snowglobe'
  | 'cake';

export type PropId = 'shaker' | 'crystal' | 'sign' | 'brush' | 'piggy';

export type BroadcastPhase =
  | 'prelive'
  | 'warmup'
  | 'tan_test'
  | 'heating_up'
  | 'rule_storm'
  | 'finale_ready'
  | 'endless';

export interface ChatMessage {
  id: string;
  sender: string;
  badge?: string;
  badgeType?: 'vip' | 'mod' | 'demoted' | 'muted' | 'sealed' | 'caller' | 'host' | 'system' | 'gift' | 'callback';
  text: string;
  isTan?: boolean;
  isHost?: boolean;
  isGift?: boolean;
  isViolation?: boolean;
  timestamp: number;
}

export interface GiftBanner {
  id: string;
  sender: string;
  giftType: GiftType;
  giftName: string;
  count: number;
  note?: string;
}

export type CallerId =
  | 'fish'
  | 'pigfarmer'
  | 'traveler'
  | 'worker'
  | 'skeptic'
  | 'bicker'
  | 'veteran'
  | 'tan_blind_test'
  | 'tan_piggy_duel'
  | 'tandaoyou';

export type CallerMood = 'neutral' | 'curious' | 'happy' | 'shocked' | 'laughing' | 'smug';

export interface LockedFishSecret {
  posture: string;
  postureCanon: 'crossleg' | 'crossed_knee' | 'leaning' | 'standing';
  facing: string;
  facingCanon: 'north' | 'south' | 'window' | 'lamp';
  color: string;
  colorCanon: 'red' | 'green' | 'white' | 'blue';
  colorHex: string;
}

export interface LockedTanBlindSecret {
  posture: string;
  postureCanon: 'crossleg' | 'crossed_knee' | 'leaning' | 'standing';
  facing: string;
  facingCanon: 'north' | 'south' | 'east' | 'west';
  activity: string;
  activityCanon: 'sweet_potato' | 'spin_pen' | 'milk_tea' | 'screenshot';
  activityEmoji: string;
}

export interface LockedWorkerSecret {
  prize: string;
  tier: 'jackpot' | 'mid' | 'gag';
  bribeAccepted?: boolean;
  playerPrediction?: string;
}

export interface LockedSkepticSecret {
  item: string;
  canon: 'coffee_potato' | 'mulled_wine' | 'luosifen' | 'cat_figure' | 'candy_tin' | 'empty';
  emoji: string;
  clues: {
    sound: string;
    smell: string;
    temp: string;
    weight: string;
    redHerring: string;
  };
}

export interface LockedBickerSecret {
  culprit: 'roommate' | 'self' | 'cat';
  culpritLabel: string;
  truthLine: string;
  roommateDefense: string;
}

export interface CallerRequest {
  id: CallerId;
  name: string;
  tag: string;
  teaser: string;
  isVip?: boolean;
  isTan?: boolean;
  priority: number;
}

export interface ActiveCallerState {
  id: CallerId;
  name: string;
  tag: string;
  mood: CallerMood;
  blurred: boolean;
  sealedSecretLabel?: string;
  secretRevealed: boolean;
  talismanSlappedUrl?: string;
  speakingUntil: number;
  lastLine: string;
  turns: number;
  maxProbeTurns?: number;
  resolved: boolean;
  // Working player guess memory (allows revising guesses before reveal!)
  workingGuess: {
    posture?: string;
    facing?: string;
    color?: string;
    activity?: string;
    item?: string;
    culprit?: string;
    rawText?: string;
  };
  // Scenario-specific locked secrets
  fishSecret?: LockedFishSecret;
  tanBlindSecret?: LockedTanBlindSecret;
  workerSecret?: LockedWorkerSecret;
  skepticSecret?: LockedSkepticSecret;
  bickerSecret?: LockedBickerSecret;
  chosenDestination?: string;
  namedCat?: string;
  redHerringDropped?: boolean;
  finaleStep?: 'recap' | 'wish' | 'done';
}

export interface FortuneStick {
  rank: string;
  title: string;
  verse: string;
  vibe: 'lucky' | 'chaos' | 'piggy' | 'money' | 'travel';
}

export type TanViolationKind =
  | 'split_daoyou'
  | 'direct_daoyou'
  | 'quote_excuse'
  | 'fee_heckle'
  | 'miss_roast'
  | 'talisman_doubt'
  | 'rule_loophole';

export interface TanViolationEvent {
  id: string;
  kind: TanViolationKind;
  summary: string;
  excuse: string;
  createdAt: number;
}

export type TanPunishmentType =
  | 'mute'
  | 'unmute'
  | 'demote'
  | 'restore_mod'
  | 'kick_mic'
  | 'confiscate'
  | 'fine_milktea'
  | 'fine_dumpling'
  | 'fine_rocket'
  | 'fine_cake'
  | 'talisman_seal'
  | 'apology'
  | 'new_rule'
  | 'forgive';

export interface TanMemory {
  daxianHits: number;
  daxianMisses: number;
  consecutiveHits: number;
  consecutiveMisses: number;
  piggyHistory: Array<{ target: '小红猪' | '柠檬猪'; misses: number; avoidedFive: boolean }>;
  signFlips: number;
  lastSignMode: SignMode;
  classicMoments: string[];
  tanChallengesIssued: number;
  tanOutsmartedCount: number;
}

export interface TanState {
  isMod: boolean;
  mutedUntil: number;
  sealedTalismanUrl: string | null;
  sealedUntil: number;
  violations: number;
  muteCount: number;
  demoteCount: number;
  kickCount: number;
  talismanSealCount: number;
  forgiveCount: number;
  confiscatedCoins: number;
  giftsSentCount: number;
  honorificLevel: number; // Escalates to absurdly formal imperial titles after repeated title punishments!
  customRules: string[];
  activeViolation: TanViolationEvent | null;
  memory: TanMemory;
}

/**
 * Forward-compatible hook for future independent Christmas Travel Chapters
 * (LA / London / Switzerland / Alps) so Finale isn't hard-coupled to a single static ending.
 */
export interface FinaleChapterHook {
  unlocked: boolean;
  selfDivinationDone: boolean;
  selectedDestination: string | null;
  selectedScene: WindowScene | null;
  readyForFutureChapters: boolean;
}

export interface BroadcastStats {
  startedAt: number;
  phase: BroadcastPhase;
  heat: number; // 0..100 live entertainment momentum
  viewers: number;
  peakViewers: number;
  likes: number;
  rocketsReceived: number;
  talismansDrawn: number;
  sticksShaken: number;
  callersHandled: number;
  redPiggyAvoidedFiveTimes: boolean;
  lemonPiggyHit: boolean;
  rainStopped: boolean;
  ruleEnforced: boolean;
  titles: string[];
  latestTalismanUrl: string | null;
  chosenWishCity: string | null;
  finaleChapter: FinaleChapterHook;
}

export interface CueCard {
  id: string;
  from: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface PersistedLiveSave {
  version: 2;
  savedAt: number;
  windowScene: WindowScene;
  signMode: SignMode;
  completedCallers: CallerId[];
  stats: BroadcastStats;
  tan: TanState;
}
