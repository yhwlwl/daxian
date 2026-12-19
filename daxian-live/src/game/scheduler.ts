import {
  BroadcastChronicle,
  BroadcastPhase,
  BroadcastStats,
  DirectorMilestoneFlags,
  NaturalSchedulerState,
  SchedulerBeatId,
  SchedulerBeatRecord,
  SchedulerBeatStatus,
} from '../types';

export const MAINLINE_BEAT_ORDER: SchedulerBeatId[] = [
  'opening_shaker',
  'fish_call',
  'skeptic_call',
  'tan_blind_test',
  'piggy_daily',
  'bicker_case',
  'rules_and_talisman',
  'rain_to_snow',
  'self_divination',
];

export const MAINLINE_PREREQ_BEATS: SchedulerBeatId[] = [
  'opening_shaker',
  'fish_call',
  'skeptic_call',
  'tan_blind_test',
  'piggy_daily',
  'bicker_case',
  'rules_and_talisman',
  'rain_to_snow',
];

export function createInitialSchedulerState(now = Date.now()): NaturalSchedulerState {
  const beats = {} as Record<SchedulerBeatId, SchedulerBeatRecord>;
  for (const id of MAINLINE_BEAT_ORDER) {
    beats[id] = { status: 'pending' };
  }
  return {
    beats,
    lastPlayerActionAt: now,
    lastNudgeAt: now,
    lastSideOfferAt: now,
  };
}

/**
 * Normalizes / migrates a saved scheduler state (including legacy pre-VNext saves
 * that had `studioPaused` and lacked `scheduler`) strictly from genuine milestone flags
 * and chronicle records — NEVER fabricates unexperienced progress.
 */
export function syncSchedulerFromTruth(
  existing: NaturalSchedulerState | undefined,
  flags: DirectorMilestoneFlags,
  stats: BroadcastStats,
  chronicle: BroadcastChronicle,
  now = Date.now()
): NaturalSchedulerState {
  const state: NaturalSchedulerState = existing
    ? {
        beats: { ...createInitialSchedulerState(now).beats, ...existing.beats },
        lastPlayerActionAt: existing.lastPlayerActionAt || now,
        lastNudgeAt: existing.lastNudgeAt || now,
        lastSideOfferAt: existing.lastSideOfferAt || now,
        snowArrivedAt: existing.snowArrivedAt,
      }
    : createInitialSchedulerState(now);

  const hasRedPiggy =
    Boolean(flags.act5RedPiggyDone) || chronicle.piggyRecords.some((r) => r.target === '小红猪');
  const hasLemonPiggy =
    Boolean(flags.act5LemonPiggyDone) || chronicle.piggyRecords.some((r) => r.target === '柠檬猪');
  const piggyBothDone = (hasRedPiggy && hasLemonPiggy) || (flags.act5PiggyDone && hasLemonPiggy);

  const resolvedMap: Record<SchedulerBeatId, boolean> = {
    opening_shaker: flags.act1ShookStick || stats.sticksShaken > 0,
    fish_call: flags.act2FirstCallDone,
    skeptic_call: flags.act3SkepticDone,
    tan_blind_test: flags.act4TanExposed,
    piggy_daily: piggyBothDone,
    bicker_case: flags.act6BickerDone,
    rules_and_talisman:
      flags.act6RuleStormDone && (flags.act7TalismanDone || chronicle.drawnTalismans.length > 0),
    rain_to_snow: flags.act7SnowDone || stats.rainStopped,
    self_divination: stats.finaleChapter.selfDivinationDone || stats.finaleChapter.journeyCompleted,
  };

  for (const id of MAINLINE_BEAT_ORDER) {
    const rec = state.beats[id] || { status: 'pending' as SchedulerBeatStatus };
    if (resolvedMap[id]) {
      state.beats[id] = {
        ...rec,
        status: 'resolved',
        resolvedAt: rec.resolvedAt || now,
      };
    } else if (rec.status === 'resolved') {
      // Never claim resolved if real flags/chronicle disagree
      state.beats[id] = { status: 'pending' };
    }
  }

  return state;
}

export function setBeatStatus(
  state: NaturalSchedulerState,
  beat: SchedulerBeatId,
  status: SchedulerBeatStatus,
  now = Date.now()
): void {
  const prev = state.beats[beat] || { status: 'pending' };
  const next: SchedulerBeatRecord = { ...prev, status };
  if (status === 'offered' && !next.offeredAt) next.offeredAt = now;
  if (status === 'deferred') next.deferredAt = now;
  if (status === 'resolved') next.resolvedAt = now;
  state.beats[beat] = next;
}

/**
 * Returns the next unresolved mainline beat in natural live order, or null if all 9 beats are resolved.
 */
export function getNextMainlineBeat(state: NaturalSchedulerState): SchedulerBeatId | null {
  for (const id of MAINLINE_BEAT_ORDER) {
    if (state.beats[id]?.status !== 'resolved') {
      return id;
    }
  }
  return null;
}

/**
 * Strict gate for Act 8 Self-Divination / Finale: returns true ONLY when every single
 * studio mainline prerequisite (01..08) has been genuinely completed.
 */
export function areAllMainlinePrereqsResolved(state: NaturalSchedulerState): boolean {
  return MAINLINE_PREREQ_BEATS.every((id) => state.beats[id]?.status === 'resolved');
}

export function derivePhaseFromScheduler(
  state: NaturalSchedulerState,
  stats: BroadcastStats,
  journeyActive: boolean
): BroadcastPhase {
  if (stats.finaleChapter.signedOff) return 'endless';
  if (stats.finaleChapter.journeyCompleted) return 'act10_finale';
  if (journeyActive) return 'act9_journey';

  const next = getNextMainlineBeat(state);
  switch (next) {
    case 'opening_shaker':
      return 'act1_opening';
    case 'fish_call':
      return 'act2_first_call';
    case 'skeptic_call':
      return 'act3_challenge';
    case 'tan_blind_test':
      return 'act4_tan_expose';
    case 'piggy_daily':
      return 'act5_piggy_chaos';
    case 'bicker_case':
      return 'act6_case_and_rules';
    case 'rules_and_talisman':
      return 'act6_case_and_rules';
    case 'rain_to_snow':
      return 'act7_talisman_snow';
    case 'self_divination':
      return 'act8_self_divine';
    default:
      return 'act8_self_divine';
  }
}

export interface IdleNudgeDecision {
  kind: 'none' | 'gentle_chat' | 'light_guide';
  beat: SchedulerBeatId;
}

/**
 * Evaluates non-intrusive idle pacing:
 * - Never fires while player is busy (typing, in active call, in Piggy/Talisman modal, or in V4).
 * - First gentle in-character chat nudge after ~15s idle (at most once per beat offer window).
 * - Light clickable guidance card after ~34s idle (only if beat is still pending/offered/deferred).
 */
export function evaluateIdleNudge(
  state: NaturalSchedulerState,
  isBusy: boolean,
  now = Date.now()
): IdleNudgeDecision {
  const beat = getNextMainlineBeat(state);
  if (!beat || isBusy) return { kind: 'none', beat: beat || 'self_divination' };

  const rec = state.beats[beat];
  if (!rec || rec.status === 'active' || rec.status === 'resolved') {
    return { kind: 'none', beat };
  }

  // After rain turns to snow, give players ~6s of peaceful snow-night breathing room before Tan's finale question
  if (beat === 'self_divination' && state.snowArrivedAt && now - state.snowArrivedAt < 6500) {
    return { kind: 'none', beat };
  }

  const idleMs = now - state.lastPlayerActionAt;
  const sinceNudgeMs = now - state.lastNudgeAt;

  // Light clickable guide after ~34s idle
  if (idleMs >= 34000 && (!rec.guidedAt || now - rec.guidedAt >= 48000)) {
    return { kind: 'light_guide', beat };
  }

  // Gentle in-character chat nudge after ~15s idle
  if (idleMs >= 15000 && sinceNudgeMs >= 18000 && (!rec.nudgedAt || now - rec.nudgedAt >= 36000)) {
    return { kind: 'gentle_chat', beat };
  }

  return { kind: 'none', beat };
}
