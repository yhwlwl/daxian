/** Test-only entry: mounts the real fifth-act component with a small local fixture. */
import '../src/styles/main.css';
import { createInitialV4Progress, V4StoryDirector } from '../src/game/v4Director';
import type { V4DirectorHost } from '../src/game/v4Director';
import type { BroadcastChronicle, BroadcastStats } from '../src/types';

const stage = document.querySelector<HTMLElement>('#qaStage');
if (!stage) throw new Error('WebGL QA stage is missing');

// A deterministic placeholder for the player-drawn talisman. The component,
// WebGL renderer, particle formations, scenery and HUD are the real game code.
const stats = { latestTalismanUrl: null } as BroadcastStats;
const chronicle = { drawnTalismans: [] } as unknown as BroadcastChronicle;
const progress = createInitialV4Progress();
progress.act = 'act5_particles';
const host = new Proxy({ getStats: () => stats, getChronicle: () => chronicle, getTan: () => ({}) }, {
  get: (target, key) => (target as any)[key] ?? (() => {}),
}) as V4DirectorHost;
new V4StoryDirector(stage, progress, host);
