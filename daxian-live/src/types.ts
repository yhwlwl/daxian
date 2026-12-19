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
  | 'act1_opening'
  | 'act2_first_call'
  | 'act3_challenge'
  | 'act4_tan_expose'
  | 'act5_piggy_chaos'
  | 'act6_case_and_rules'
  | 'act7_talisman_snow'
  | 'act8_self_divine'
  | 'act9_journey'
  | 'act10_finale'
  | 'endless';

export type WeatherPredictionKind = 'stop_snow' | 'heavier_rain' | 'chaos_thunder';

export interface ChatMessage {
  id: string;
  sender: string;
  badge?: string;
  badgeType?:
    | 'vip'
    | 'mod'
    | 'demoted'
    | 'muted'
    | 'sealed'
    | 'caller'
    | 'host'
    | 'system'
    | 'gift'
    | 'callback';
  text: string;
  isTan?: boolean;
  isHost?: boolean;
  isGift?: boolean;
  isViolation?: boolean;
  isClue?: boolean;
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
  | 'traveler'
  | 'worker'
  | 'skeptic'
  | 'bicker'
  | 'veteran'
  | 'gift_box'
  | 'choice_divine'
  | 'reverse_quiz'
  | 'tan_blind_test'
  | 'tan_piggy_duel'
  | 'tandaoyou';

export type CallerMood = 'neutral' | 'curious' | 'happy' | 'shocked' | 'laughing' | 'smug';

export type FishPostureCanon = 'crossleg' | 'crossed_knee' | 'lounging' | 'leaning' | 'standing';
export type FishFacingCanon = 'window' | 'lamp' | 'north' | 'south' | 'front';
export type FishColorCanon = 'red' | 'green' | 'white' | 'blue';
export type FishOutfitCanon = 'sweater' | 'pajamas' | 'hoodie' | 'coat';

export interface LockedFishSecret {
  posture: string;
  postureCanon: FishPostureCanon;
  facing: string;
  facingCanon: FishFacingCanon;
  color: string;
  colorCanon: FishColorCanon;
  outfitCanon: FishOutfitCanon;
  colorHex: string;
  gesture?: string;
  backdrop?: string;
  promptQuestion?: string;
  clues?: {
    clothes: string;
    posture: string;
    light: string;
    colorTone: string;
  };
}

export type TanPostureCanon = 'crossleg' | 'crossed_knee' | 'leaning' | 'standing' | 'upright';
export type TanFacingCanon = 'north' | 'south' | 'east' | 'west' | 'window' | 'lamp' | 'bookshelf' | 'monitor';
export type TanActivityCanon = 'sweet_potato' | 'spin_pen' | 'milk_tea' | 'coffee_mug' | 'screenshot';

export interface LockedTanBlindSecret {
  photoKey: 'sweet_potato' | 'spin_pen' | 'milk_tea' | 'coffee_mug';
  posture: string;
  postureCanon: TanPostureCanon;
  facing: string;
  facingCanon: TanFacingCanon;
  activity: string;
  activityCanon: TanActivityCanon;
  activityEmoji: string;
  clues?: {
    posture: string;
    facing: string;
    activity: string;
    sound: string;
  };
}

export type GiftBoxItemCanon =
  | 'hot_water_bag'
  | 'mini_cymbal'
  | 'cat_socks'
  | 'brick_pillow'
  | 'onion_candle';

export interface LockedGiftBoxSecret {
  canon: GiftBoxItemCanon;
  item: string;
  emoji: string;
  wrapperDesc: string;
  senderNote: string;
  clues: {
    sound: string;
    weight: string;
    shape: string;
    smell: string;
  };
  callbackLine: string;
}

export interface LockedChoiceDivineSecret {
  variantId: string;
  dilemma: string;
  optionA: { key: 'A'; label: string; keywords: string[]; callback: string };
  optionB: { key: 'B'; label: string; keywords: string[]; callback: string };
}

export interface LockedReverseQuizSecret {
  prompt: string;
  options: Array<{ id: string; label: string; emoji: string; hints: string[] }>;
}

export interface LockedWorkerSecret {
  prize: string;
  tier: 'jackpot' | 'mid' | 'gag';
  bribeAccepted?: boolean;
  playerPrediction?: string;
}

export type SkepticItemCanon =
  | 'coffee_potato'
  | 'mulled_wine'
  | 'luosifen'
  | 'cat_figure'
  | 'candy_tin'
  | 'empty';

export interface LockedSkepticSecret {
  item: string;
  canon: SkepticItemCanon;
  emoji: string;
  clues: {
    sound: string;
    smell: string;
    temp: string;
    weight: string;
    edible: string;
    redHerring: string;
  };
}

export type BickerCulpritCanon = 'roommate' | 'self' | 'cat';

export interface LockedBickerSecret {
  culprit: BickerCulpritCanon;
  culpritLabel: string;
  truthLine: string;
  roommateDefense: string;
  clues: {
    location: string;
    timeline: string;
    window: string;
    trash: string;
    smell: string;
    roommateSlip: string;
  };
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

export interface ClueRecord {
  id: string;
  tag: string;
  text: string;
}

export interface RevealBreakdownRow {
  label: string;
  guessed: string;
  actual: string;
  hit: boolean;
}

export interface CallerRevealResult {
  title: string;
  subtitle: string;
  hitCount: number;
  totalCount: number;
  rows: RevealBreakdownRow[];
  reactionLine: string;
  rewardNote?: string;
  skipped?: boolean;
}

export interface WorkingGuess {
  posture?: FishPostureCanon | TanPostureCanon;
  postureLabel?: string;
  facing?: FishFacingCanon | TanFacingCanon;
  facingLabel?: string;
  color?: FishColorCanon;
  colorLabel?: string;
  freeColorText?: string;
  outfitHint?: string;
  activity?: TanActivityCanon;
  activityLabel?: string;
  item?: SkepticItemCanon;
  itemLabel?: string;
  freeItemText?: string;
  giftItem?: GiftBoxItemCanon;
  giftItemLabel?: string;
  culprit?: BickerCulpritCanon;
  culpritLabel?: string;
  freeGuessText?: string;
  rawText?: string;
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
  roommateSpeakingUntil?: number;
  lastLine: string;
  turns: number;
  probesUsed: number;
  maxProbeTurns?: number;
  resolved: boolean;
  skipped?: boolean;
  hasAttempted?: boolean;
  guessCount?: number;
  workingGuess: WorkingGuess;
  eliminated: string[];
  discoveredClues: ClueRecord[];
  askedTopics: string[];
  bucketDepth?: Record<string, number>;
  crystalUsedOnCaller?: boolean;
  pendingConfirmCandidate?: string;
  revealResult?: CallerRevealResult;
  /** Free-flow caller chat history of player guesses (never fabricates skipped guesses) */
  guessHistory?: string[];
  singleQuestionAsked?: boolean;
  // Scenario-specific locked secrets
  fishSecret?: LockedFishSecret;
  tanBlindSecret?: LockedTanBlindSecret;
  workerSecret?: LockedWorkerSecret;
  skepticSecret?: LockedSkepticSecret;
  bickerSecret?: LockedBickerSecret;
  giftBoxSecret?: LockedGiftBoxSecret;
  choiceDivineSecret?: LockedChoiceDivineSecret;
  reverseQuizSecret?: LockedReverseQuizSecret;
  chosenDestination?: string;
  namedCat?: string;
  chosenChoice?: 'A' | 'B';
  reverseHiddenItem?: string;
  reverseCallerGuesses?: string[];
  reverseCallerWon?: boolean;
  redHerringDropped?: boolean;
  finaleStep?: 'recap' | 'wish' | 'done';
}

export type LaTalismanOutcome = 'caught_clean' | 'hotdog_sauce' | 'balloon_chaos';
export type CabinCakeOutcome = 'fed_piggy_first' | 'piggy_snatched' | 'dodged_piggy';

export interface PiggyBoxSlot {
  index: number;
  isTarget: boolean;
  name: string;
  icon: string;
  line: string;
  opened: boolean;
}

export interface ActivePiggyState {
  active: boolean;
  mode?: 'normal' | 'reverse';
  round: 1 | 2;
  targetName: '小红猪' | '柠檬猪';
  slots: PiggyBoxSlot[];
  misses: number;
  finishedRound: boolean;
  avoidedFive: boolean;
  reverseHiddenIndex?: number | null;
  reverseTanTried?: number[];
  reverseTanLine?: string;
  reverseOutcome?: 'tan_won' | 'daxian_won' | null;
  reverseRoundCount?: number;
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
  honorificLevel: number;
  customRules: string[];
  activeViolation: TanViolationEvent | null;
  memory: TanMemory;
}

export type JourneyStopId = 'la' | 'london' | 'swiss_town' | 'alps';

export interface JourneyPostcard {
  stopId: JourneyStopId;
  city: string;
  caption: string;
  blessing: string;
  souvenir?: string;
}

export interface JourneyState {
  active: boolean;
  route: JourneyStopId[];
  stepIndex: number;
  interactedStops: JourneyStopId[];
  postcards: JourneyPostcard[];
  completed: boolean;
  preferredStart?: JourneyStopId;
  chosenSouvenir?: string;
  customWishText?: string;
}

export interface FinaleChapterHook {
  unlocked: boolean;
  selfDivinationDone: boolean;
  journeyCompleted: boolean;
  signedOff: boolean;
  selectedDestination: string | null;
  selectedScene: WindowScene | null;
  readyForFutureChapters: boolean;
  permanentWorldUnlocked?: boolean;
}

export type PropChainEventId =
  | 'rocket_hit_tree'
  | 'tree_fixed'
  | 'piggy_stole_dumpling'
  | 'piggy_sealed'
  | 'fee_storm'
  | 'rain_stopped'
  | 'easter_0617'
  | 'cake_shared';

export interface ChronicleTalisman {
  dataUrl: string;
  label: string;
  createdAt: number;
  slappedOnTan: boolean;
}

export interface ChronicleCallerRecord {
  callerId: CallerId;
  name: string;
  outcome: 'hit' | 'partial' | 'miss' | 'skipped' | 'open';
  summary: string;
  timestamp: number;
  revisedToHit?: boolean;
  firstGuess?: string;
  finalGuess?: string;
}

export interface ChronicleTanAction {
  action: TanPunishmentType;
  summary: string;
  timestamp: number;
}

export interface ChronicleSouvenir {
  stopId: JourneyStopId;
  item: string;
  note: string;
}

export type V4ActId =
  | 'studio'
  | 'act1_teleport'
  | 'act2_la'
  | 'act3_swiss'
  | 'act4_alps_cabin'
  | 'act5_particles'
  | 'act6_bloom'
  | 'act7_signoff';

export type SunsetKind = 'peach' | 'gold' | 'violet';

export interface LaPostcardData {
  dataUrl: string;
  sunsetActual: SunsetKind;
  sunsetGuessed?: SunsetKind;
  hit?: boolean;
  caption: string;
  createdAt: number;
  /** State actually present in the captured frame (V5.4 and later). */
  talismanOutcome?: LaTalismanOutcome;
  expression?: 'pleased' | 'excuse' | 'relaxed';
  pigPose?: number;
  cameraOffset?: number;
}

export interface SnowglobeDesign {
  base: 'walnut' | 'brass' | 'ice';
  building: 'chalet' | 'tree' | 'peak';
  figure: 'red_piggy' | 'lemon_piggy' | 'snowman';
  weather: 'snow' | 'gold_dust' | 'aurora';
  previewDataUrl?: string;
}

export interface CabinPlacement {
  id: 'snowglobe' | 'la_postcard' | 'talisman' | 'red_piggy';
  label: string;
  xPct: number; // 8..92
  yPct: number; // 18..78
}

export interface V4StoryProgress {
  act: V4ActId;
  /** Act 1 sub-step */
  act1Step: 'self_divine' | 'tan_call' | 'talisman_cast' | 'done';
  act1DivinationLine?: string;
  /** The selected V5.4 fortune ID; older saves may only contain the old line. */
  act1FortuneId?: 'fortune_1' | 'fortune_2' | 'fortune_3';
  /** Stable checkpoints inside the V5.4 teleport ritual; absent in older saves. */
  act1RitualStep?: 'eyes' | 'summon' | 'mantra' | 'burp' | 'cast';
  /** Act 2 LA sub-state */
  laLanded: boolean;
  laExploredSpots: string[];
  laCluesFound: string[];
  laPiggyFound: boolean;
  laReversePiggyDone: boolean;
  laTalismanOutcome?: LaTalismanOutcome;
  laSunsetActual?: SunsetKind;
  laSunsetGuess?: SunsetKind;
  laFerrisDone: boolean;
  laLondonCameoDone: boolean;
  laDaxianX: number;
  /** V5.4 coast checkpoints live in the existing director save. */
  laV54WorldX?: number;
  laV54WorldY?: number;
  laV54ShopSeen?: boolean;
  laV54ShopBeat?: 'intro' | 'offer' | 'try';
  laV54ShopAge?: number;
  laV54RecallComplete?: boolean;
  /** Resumable beats for the hotdog / recall / chase lead-in sequence. */
  laV54HotdogBeat?: 'approach' | 'call' | 'shout' | 'returning' | 'after_return' | 'pig_cue' | 'chase';
  laV54HotdogAge?: number;
  laV54HotdogAnchorX?: number;
  laV54PenguinX?: number;
  laV54PigX?: number;
  /** Accident badges from 海风救符 2.0 (allows Hidden Dual Combo ketchup+balloon cleanly while keeping LaTalismanOutcome) */
  laV54FlightAccidents?: { ketchup: boolean; balloon: boolean };
  /** In-progress Flight 2.0 flight/ending snapshot so reload never loses accident state or skips finale. */
  laV54WindEnding?: {
    outcome: LaTalismanOutcome;
    elapsed: number;
    x: number;
    y: number;
    angle: number;
    phase?: 'flying' | 'ending';
    hitKetchup?: boolean;
    hitBalloon?: boolean;
    penX?: number;
    penY?: number;
    penVx?: number;
    penVy?: number;
    rabbitX?: number;
    pigX?: number;
    cameraOffset?: number;
    chaseTime?: number;
  };
  laV54WheelReached?: boolean;
  laV54GuessRevealed?: boolean;
  laV54DepartureReady?: boolean;
  laV54PoseSnapshot?: { rabbitX: number; penguinX: number; pigX: number; baselineY: number; cameraOffset: number; sunset: SunsetKind };
  laV54LondonBeat?: 'arrival' | 'portal';
  laV54LondonAge?: number;
  /** Act 3 Swiss sub-state */
  swissLanded: boolean;
  swissMarketSpots: string[];
  swissBargainDone: boolean;
  swissSnowglobeDone: boolean;
  swissTrackPhase: 'dispatch_crew' | 'piggy_sabotage' | 'depart_ready' | 'departed';
  swissTrainDone: boolean;
  swissDaxianX: number;
  /** V5.5 Swiss Christmas Market & Snow Country Train checkpoints */
  swissV55Stage?: 'market' | 'train';
  swissV55MarketPhase?: 'arrive' | 'order' | 'reject' | 'translate' | 'guess' | 'handoff' | 'board_walk';
  swissV55PaymentRejected?: boolean;
  swissV55GuessHistory?: Array<'sausage' | 'scarf' | 'nutcracker'>;
  swissV55MarketResolved?: boolean;
  swissV55CakeBoxAcquired?: boolean;
  swissV55HotDrinksCount?: number;
  swissV55TalismanMarked?: boolean;
  swissV55TrainBoarded?: boolean;
  swissV55TrainPhase?: 'board' | 'depart' | 'free_view' | 'approach' | 'tunnel' | 'pig_reveal' | 'pig_rescue' | 'cabin_handoff';
  swissV55TrainChatDone?: boolean;
  swissV55QuietForeshadowDone?: boolean;
  swissV55TunnelApproachRequested?: boolean;
  swissV55LampOn?: boolean;
  swissV55PigPresent?: boolean;
  swissV55LondonTicketAcquired?: boolean;
  /** Act 4 Alps Cabin sub-state (V5.6A Snow-Night Cabin & Runaway Spell + legacy save compatibility) */
  snowDuel?: 'pending' | 'finished';
  snowLevel?: string;
  snowScore?: number[];
  springStage?: 'dawn' | 'opening';
  cabinDoorOpened: boolean;
  cabinFireplaceLit: boolean;
  cabinExploredSpots: string[];
  cabinPlacementsDone: boolean;
  cabinCallbacksDone: boolean;
  cabinAwardsDone: boolean;
  cabinCakeDone: boolean;
  cabinCakeOutcome?: CabinCakeOutcome;
  /** V5.6A stable checkpoint inside Act 4 cabin; absent in pre-V5.6A saves (safely migrated at load). */
  cabinV56aStage?:
    | 'cabin_arrival'
    | 'cabin_fire'
    | 'cabin_explore'
    | 'talisman_anomaly'
    | 'draw_spell'
    | 'stabilize_talisman'
    | 'rescue_penguin'
    | 'guide_starlight'
    | 'balcony_door'
    | 'balcony_talisman'
    | 'talisman_dissolve';
  cabinV56aTalismanDried?: boolean;
  cabinV56aSpellDone?: boolean;
}

/**
 * Unified real-playthrough chronicle powering Act 1-7 foreshadowing callbacks,
 * tree ornaments, annual awards, souvenir posters, and the permanent world.
 * Strictly records ONLY genuinely experienced events (never fabricates skipped/unplayed content).
 */
export interface BroadcastChronicle {
  drawnTalismans: ChronicleTalisman[];
  callerRecords: ChronicleCallerRecord[];
  piggyRecords: Array<{
    target: '小红猪' | '柠檬猪';
    misses: number;
    avoidedFive: boolean;
    timestamp: number;
  }>;
  reversePiggyRecords?: Array<{
    target: '小红猪' | '柠檬猪';
    hiddenIndex?: number;
    tanTries: number;
    tanWon: boolean;
    timestamp: number;
  }>;
  piggySealedCount?: number;
  rulesCreated: string[];
  tanActions: ChronicleTanAction[];
  tanRuleOutcome?: 'forgiven' | 'reminded' | 'muted';
  propChainEvents: PropChainEventId[];
  journeySouvenirs: ChronicleSouvenir[];
  classicMoments: string[];
  callerHighlightLines?: string[];
  customWishText?: string;
  easter0617Found: boolean;
  treeFixedCount: number;
  cakeSlicesShared: number;
  /** V4.0 persistent adventure inventory */
  vulgarCoins?: number;
  laTalismanOutcome?: LaTalismanOutcome;
  cabinCakeOutcome?: CabinCakeOutcome;
  laPostcard?: LaPostcardData;
  snowglobe?: SnowglobeDesign;
  trainPhotoUrl?: string;
  treePhotoUrl?: string;
  bloomPhotoUrl?: string;
  cabinPlacements?: CabinPlacement[];
  annualAwards?: Array<{ title: string; reason: string }>;
  /** V5.5 Swiss Market & Snow Country Train persistent keepsake flags */
  swissCakeBoxUnopened?: boolean;
  swissHotDrinksCount?: number;
  swissTalismanMarked?: boolean;
  swissLondonTicketAcquired?: boolean;
  swissPigReunited?: boolean;
}

/**
 * Dual-Save V4.0 Permanent World Archive (stored independently from mainline `story_save`).
 * Unlocking once preserves the user's Permanent Christmas World, keepsakes, cabin placements,
 * and Particle Lab forever—even if they start a brand-new mainline playthrough.
 */
export interface V4PermanentWorldArchive {
  version: 1;
  signedOffOnce: boolean;
  codaSegment?: number;
  completedAt: string;
  stats: BroadcastStats;
  tan: TanState;
  chronicle: BroadcastChronicle;
}

export interface BroadcastStats {
  oracle?: import('./game/oracle').Ledger;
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
  weatherPrediction: WeatherPredictionKind | null;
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
  escalatedText?: string;
  actionLabel?: string;
  persistent?: boolean;
  propHint?: PropId | null;
  createdAt?: number;
  onAction?: () => void;
}

export interface EmptyRevealPromptData {
  callerId: CallerId;
  callerName: string;
  tanQuip: string;
  hint: string;
  blindOptions: Array<{ label: string; say: string }>;
}

export type SchedulerBeatId =
  | 'opening_shaker'
  | 'fish_call'
  | 'skeptic_call'
  | 'tan_blind_test'
  | 'piggy_daily'
  | 'bicker_case'
  | 'rules_and_talisman'
  | 'rain_to_snow'
  | 'self_divination';

export type SchedulerBeatStatus =
  | 'pending'
  | 'offered'
  | 'accepted'
  | 'active'
  | 'resolved'
  | 'deferred';

export interface SchedulerBeatRecord {
  status: SchedulerBeatStatus;
  offeredAt?: number;
  nudgedAt?: number;
  guidedAt?: number;
  deferredAt?: number;
  resolvedAt?: number;
}

export interface NaturalSchedulerState {
  beats: Record<SchedulerBeatId, SchedulerBeatRecord>;
  lastPlayerActionAt: number;
  lastNudgeAt: number;
  lastSideOfferAt: number;
  snowArrivedAt?: number;
}

export interface PendingCallbackEvent {
  id: string;
  callerId: CallerId;
  sender: string;
  badge?: string;
  text: string;
  giftType?: GiftType;
  giftName?: string;
  giftNote?: string;
  giftBoost?: number;
  recordPrediction?: { hit: boolean; topic: string };
  chronicleRecord?: ChronicleCallerRecord;
  addTitle?: string;
  daxianReact?: { mood: DaxianMood; caption: string; duration?: number };
  dueAt: number;
  fired?: boolean;
}

export interface DirectorMilestoneFlags {
  act1ShookStick: boolean;
  act2FirstCallDone: boolean;
  act3SkepticDone: boolean;
  act4TanExposed: boolean;
  act5PiggyDone: boolean;
  act5RedPiggyDone?: boolean;
  act5LemonPiggyDone?: boolean;
  reversePiggyDone?: boolean;
  act6BickerDone: boolean;
  act6RuleStormDone: boolean;
  act7TalismanDone: boolean;
  act7SnowDone: boolean;
  act8FinaleUnlocked: boolean;
  rocketHitTreeFired: boolean;
  piggyDumplingFired: boolean;
  feeStormFired: boolean;
  talismanDoubtFired: boolean;
  snowPromptFired: boolean;
  tanBlindQueued: boolean;
  tanPiggyQueued: boolean;
  tanFinaleQueued: boolean;
}

export interface PersistedLiveSave {
  version: 4;
  savedAt: number;
  windowScene: WindowScene;
  signMode: SignMode;
  finaleCakeActive: boolean;
  cakeCut: boolean;
  treeTilted: boolean;
  completedCallers: CallerId[];
  regularPoolIds: CallerId[];
  waitingQueue: CallerRequest[];
  activeCaller: ActiveCallerState | null;
  activePiggy: ActivePiggyState | null;
  pausedPiggy: ActivePiggyState | null;
  journey: JourneyState;
  v4Progress?: V4StoryProgress;
  stats: BroadcastStats;
  tan: TanState;
  chronicle: BroadcastChronicle;
  recentChats: ChatMessage[];
  flags: DirectorMilestoneFlags;
  scheduler?: NaturalSchedulerState;
  pendingCallbacks?: PendingCallbackEvent[];
  firedCallbackIds?: string[];
  /** @deprecated Legacy pre-VNext save field kept solely for silent migration */
  studioPaused?: boolean;
}
