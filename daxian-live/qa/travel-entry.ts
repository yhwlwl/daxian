/** Test-only fixtures mount the real story director at the requested journey checkpoint. */
import '../src/styles/main.css';
import { createInitialV4Progress, V4StoryDirector } from '../src/game/v4Director';
import type { V4DirectorHost } from '../src/game/v4Director';
import type { BroadcastChronicle, BroadcastStats, V4StoryProgress } from '../src/types';

const stage = document.querySelector<HTMLElement>('#qaStage');
if (!stage) throw new Error('Travel QA stage is missing');
const isSwiss = new URLSearchParams(location.search).get('act') === 'swiss';
const progress = createInitialV4Progress();
progress.act = isSwiss ? 'act3_swiss' : 'act2_la';
progress.laTalismanOutcome = 'hotdog_sauce';
const chronicle = { drawnTalismans: [], callerHighlightLines: [], laTalismanOutcome: 'hotdog_sauce' } as unknown as BroadcastChronicle;
const stats = {} as BroadcastStats;
const qa = window as any;
qa.travelProgress = progress;
const host = new Proxy({
  getStats: () => stats,
  getChronicle: () => chronicle,
  getTan: () => ({}),
  onProgressPersisted: (next: V4StoryProgress) => { qa.travelProgress = next; },
  onMoment: (moment: string) => { (qa.travelMoments ||= []).push(moment); },
}, { get: (target, key) => (target as any)[key] ?? (() => {}) }) as V4DirectorHost;
new V4StoryDirector(stage, progress, host);
