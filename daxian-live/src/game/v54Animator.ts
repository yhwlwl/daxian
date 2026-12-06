/**
 * Shared 60 FPS smooth sprite-sequence animation helpers for V5.4 Act 1–3 scenes.
 * Eliminates chunky 8fps frame popping via:
 *  - Velocity-driven stride accumulators (feet match actual ground distance)
 *  - Tight boundary-only dual-frame micro-crossfade (crisp holds + smooth transitions)
 *  - Foot-anchored 60fps breathing, velocity tilt, step arc bounce & damped spring squash-stretch
 *  - Smooth facing turn easing (-1 <-> +1) with un-mirrored `rabbit_walk_left` support
 */

export interface ActorAnimState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stridePhase: number;
  facing: 1 | -1;
  facingScale: number;
  squash: number;
  squashVel: number;
  jumpY: number;
  lean: number;
  breathPhase: number;
}

export function createActorState(x = 0, y = 0, facing: 1 | -1 = 1, breathOffset = 0): ActorAnimState {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    stridePhase: 0,
    facing,
    facingScale: facing,
    squash: 0,
    squashVel: 0,
    jumpY: 0,
    lean: 0,
    breathPhase: breathOffset,
  };
}

export function loadV54Frames(folders: readonly string[]): Record<string, HTMLImageElement[]> {
  const out: Record<string, HTMLImageElement[]> = {};
  for (const name of folders) {
    out[name] = Array.from({ length: 8 }, (_, i) => {
      const img = new Image();
      img.src = `./assets/v54/${name}/${String(i + 1).padStart(2, '0')}.webp`;
      return img;
    });
  }
  return out;
}

export function advanceStride(state: ActorAnimState, speedPxPerSec: number, dt: number, pxPerCycle = 178): void {
  const dist = Math.abs(speedPxPerSec) * Math.max(0, dt);
  if (dist > 0.001) {
    state.stridePhase = (state.stridePhase + (dist / pxPerCycle) * 8) % 8;
  }
}

export function impulseSquash(state: ActorAnimState, amount: number): void {
  state.squashVel += amount * 11;
}

export function stepActorSpring(
  state: ActorAnimState,
  dt: number,
  targetFacing?: 1 | -1,
  targetVx?: number
): void {
  const safeDt = Math.min(0.05, Math.max(0, dt));
  state.breathPhase += safeDt * 2.55;

  if (targetFacing !== undefined) {
    state.facing = targetFacing;
  }
  // Eases facingScale smoothly across 0 (-1 <-> +1 over ~0.15s)
  const turnSpeed = safeDt * 13.5;
  const diffFace = state.facing - state.facingScale;
  if (Math.abs(diffFace) <= turnSpeed) {
    state.facingScale = state.facing;
  } else {
    state.facingScale += Math.sign(diffFace) * turnSpeed;
  }

  // Damped spring on squash & stretch
  const k = 165;
  const damp = 14.5;
  const force = -k * state.squash - damp * state.squashVel;
  state.squashVel += force * safeDt;
  state.squash += state.squashVel * safeDt;
  if (Math.abs(state.squash) < 0.0005 && Math.abs(state.squashVel) < 0.002) {
    state.squash = 0;
    state.squashVel = 0;
  }

  const vx = targetVx ?? state.vx;
  const targetLean = Math.max(-0.068, Math.min(0.068, vx * 0.00018));
  state.lean += (targetLean - state.lean) * Math.min(1, safeDt * 10);
}

export interface DrawSmoothSpriteOpts {
  scaleX?: number;
  scaleY?: number;
  tilt?: number;
  lean?: number;
  breathPhase?: number;
  breathAmp?: number;
  jumpY?: number;
  stepBounceAmp?: number;
  stridePhase?: number;
  squash?: number;
  alpha?: number;
  blendWindow?: number;
  drawShadow?: boolean;
  shadowWidthRatio?: number;
  loop?: boolean;
}

function resolveFrameImage(
  frames: HTMLImageElement[] | undefined,
  index: number,
  fallback?: HTMLImageElement[]
): HTMLImageElement | null {
  let im = frames?.[index];
  if (!im || !im.complete || im.naturalWidth === 0) {
    im = frames?.find((f) => f && f.complete && f.naturalWidth > 0);
  }
  if ((!im || !im.complete || im.naturalWidth === 0) && fallback) {
    im = fallback[index] || fallback.find((f) => f && f.complete && f.naturalWidth > 0);
  }
  return im && im.complete && im.naturalWidth > 0 ? im : null;
}

export function drawSmoothSprite(
  ctx: CanvasRenderingContext2D,
  frames: HTMLImageElement[] | undefined,
  frameFloat: number,
  x: number,
  groundY: number,
  size: number,
  footRatio: number,
  opts: DrawSmoothSpriteOpts = {},
  fallback?: HTMLImageElement[]
): void {
  const len = frames?.length || fallback?.length || 8;
  const loop = opts.loop ?? true;
  const safeFloat = Math.max(0, frameFloat);
  let idxA: number;
  let idxB: number;
  let frac: number;

  if (loop) {
    const wrapped = safeFloat % len;
    idxA = Math.floor(wrapped);
    idxB = (idxA + 1) % len;
    frac = wrapped - idxA;
  } else {
    const clamped = Math.min(len - 1, safeFloat);
    idxA = Math.floor(clamped);
    idxB = Math.min(len - 1, idxA + 1);
    frac = clamped - idxA;
  }

  const imA = resolveFrameImage(frames, idxA, fallback);
  if (!imA) return;
  const imB = idxB !== idxA ? resolveFrameImage(frames, idxB, fallback) : imA;

  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.005) return;

  const jumpY = opts.jumpY ?? 0;
  const stepBounce =
    opts.stepBounceAmp && opts.stridePhase !== undefined
      ? Math.abs(Math.sin((opts.stridePhase / len) * Math.PI * 2)) * opts.stepBounceAmp
      : 0;
  const totalLift = jumpY + stepBounce;

  const breathSin = opts.breathPhase !== undefined ? Math.sin(opts.breathPhase) : 0;
  const bAmp = opts.breathAmp ?? 0.014;
  const squash = opts.squash ?? 0;

  // Preserve volume under squash/stretch and breathing
  const sx = (opts.scaleX ?? 1) * (1 - squash * 0.55 - breathSin * bAmp * 0.5);
  const sy = (opts.scaleY ?? 1) * (1 + squash + breathSin * bAmp);
  const angle = (opts.tilt ?? 0) + (opts.lean ?? 0);

  // Soft elliptical contact shadow anchored to groundY
  if (opts.drawShadow !== false) {
    const airborneAtten = Math.max(0.35, 1 / (1 + totalLift * 0.015));
    const sw = size * (opts.shadowWidthRatio ?? 0.22) * airborneAtten;
    const sh = size * 0.042 * airborneAtten;
    ctx.save();
    ctx.globalAlpha = alpha * 0.27 * airborneAtten;
    ctx.fillStyle = '#382018';
    ctx.beginPath();
    ctx.ellipse(x, groundY + 2, sw, sh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp single-frame draw by default (zero double-outline ghosting); opt-in crossfade via blendWindow
  const bw = opts.blendWindow ?? 0;
  const edgeStart = Math.max(0.05, 1 - bw);
  let blend = 0;
  if (bw > 0 && imB && imB !== imA && frac > edgeStart) {
    const t = Math.min(1, (frac - edgeStart) / (1 - edgeStart));
    blend = t * t * (3 - 2 * t);
  }

  ctx.save();
  ctx.translate(x, groundY - totalLift);
  if (angle !== 0) ctx.rotate(angle);
  ctx.scale(Math.abs(sx) < 0.04 ? (sx < 0 ? -0.04 : 0.04) : sx, sy);

  const dx = -size * 0.5;
  const dy = -size * footRatio;

  if (blend <= 0.02 || !imB || imB === imA) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(imA, dx, dy, size, size);
  } else {
    ctx.globalAlpha = alpha * (1 - blend * 0.85);
    ctx.drawImage(imA, dx, dy, size, size);
    ctx.globalAlpha = alpha * blend;
    ctx.drawImage(imB, dx, dy, size, size);
  }
  ctx.restore();
}
