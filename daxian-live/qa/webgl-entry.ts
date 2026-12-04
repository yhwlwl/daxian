/** Test-only entry: mounts the real fifth-act component with a small local fixture. */
import '../src/styles/main.css';
import { V4Act5ParticlesOverlay } from '../src/game/v4Act5Particles';
import type { BroadcastChronicle, BroadcastStats } from '../src/types';

const stage = document.querySelector<HTMLElement>('#qaStage');
if (!stage) throw new Error('WebGL QA stage is missing');

// A deterministic placeholder for the player-drawn talisman. The component,
// WebGL renderer, particle formations, scenery and HUD are the real game code.
const stats = { latestTalismanUrl: null } as BroadcastStats;
const chronicle = { drawnTalismans: [] } as unknown as BroadcastChronicle;
new V4Act5ParticlesOverlay(stage, stats, chronicle, {
  onComplete: () => { stage.dataset.qaCompleted = 'true'; },
});
