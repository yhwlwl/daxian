import { BroadcastChronicle } from '../types';

export type ParticleMorphMode = 'talisman' | 'tree' | 'galaxy' | 'daxian_constellation' | 'gift';

export interface TreeMemoryOrnament {
  id: string;
  emoji: string;
  title: string;
  detail: string;
  color: string;
  // 3D coordinates anchored to the Christmas tree cone
  x: number;
  y: number;
  z: number;
  screenX: number;
  screenY: number;
  screenScale: number;
}

interface GlowParticle {
  // Current 3D world pos
  x: number;
  y: number;
  z: number;
  // Morph targets
  talX: number;
  talY: number;
  talZ: number;
  talSprite: SpriteKey;
  treeX: number;
  treeY: number;
  treeZ: number;
  treeAngle: number;
  treeRadius: number;
  treeSprite: SpriteKey;
  galX: number;
  galY: number;
  galZ: number;
  galRadius: number;
  galAngle: number;
  galSprite: SpriteKey;
  conX: number;
  conY: number;
  conZ: number;
  conSprite: SpriteKey;
  giftX: number;
  giftY: number;
  giftZ: number;
  giftSprite: SpriteKey;

  baseSize: number;
  twinklePhase: number;
  twinkleSpeed: number;
  stagger: number;
  spinSpeed: number;
  kind: 'leaf' | 'gold' | 'bell' | 'bow' | 'star';
}

interface HelicalRibbon {
  y: number;
  angle: number;
  speedY: number;
  speedA: number;
  hueBase: number;
  trail: Array<{ x: number; y: number; z: number }>;
}

interface ConstellationEdge {
  a: [number, number, number];
  b: [number, number, number];
}

type SpriteKey = 'gold' | 'emerald' | 'ruby' | 'cyan' | 'white' | 'cinnabar' | 'violet';

const TREE_HEIGHT = 440;
const TREE_WIDTH = 225;
const TOP_Y = -220;
const BOTTOM_Y = 220;
const FOV = 470;

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Generates real 3D memory ornaments strictly from actual playthrough events in BroadcastChronicle.
 * NEVER fabricates ornaments for events the player did not genuinely experience!
 */
export function buildRealTreeOrnaments(chronicle: BroadcastChronicle): TreeMemoryOrnament[] {
  const raw: Array<{ id: string; emoji: string; title: string; detail: string; color: string }> = [];

  if (chronicle.drawnTalismans.length > 0) {
    const t = chronicle.drawnTalismans[chronicle.drawnTalismans.length - 1];
    raw.push({
      id: 'orn-talisman',
      emoji: '📜',
      title: `亲笔灵符 · ${t.label}`,
      detail: t.slappedOnTan
        ? '你亲手画下并贴到谭道友脑门上的镇场灵符，化作了这棵圣诞树的光芒。'
        : '你亲手挥毫盖印的朱砂黄符，化作了整棵圣诞树的金色粒子。',
      color: '#ffd166',
    });
  }

  const piggyRed = chronicle.piggyRecords.find((p) => p.target === '小红猪');
  if (piggyRed) {
    raw.push({
      id: 'orn-red-piggy',
      emoji: '🐷',
      title: piggyRed.avoidedFive ? '反向明灯小红猪' : '小红猪挂件',
      detail: piggyRed.avoidedFive
        ? '史诗名场面：六选一连避五次精准避开小红猪！'
        : piggyRed.misses === 0
        ? '一发入魂，第一盒就把小红猪精准揪了出来！'
        : `翻到第 ${piggyRed.misses + 1} 盒成功揪出了小红猪！`,
      color: '#ff6b7a',
    });
  }

  const piggyLemon = chronicle.piggyRecords.find((p) => p.target === '柠檬猪');
  if (piggyLemon) {
    raw.push({
      id: 'orn-lemon-piggy',
      emoji: '🍋',
      title: '柠檬猪挂件',
      detail: `加赛四选一中，第 ${piggyLemon.misses + 1} 盒成功捕获得意洋洋的柠檬猪！`,
      color: '#ffe066',
    });
  }

  if (chronicle.rulesCreated.length > 0) {
    raw.push({
      id: 'orn-rule',
      emoji: '⚖️',
      title: '大仙行规牌',
      detail: `今晚你亲手立下新行规：「${chronicle.rulesCreated[0]}」`,
      color: '#f4a261',
    });
  } else if (chronicle.tanActions.length > 0) {
    raw.push({
      id: 'orn-tan-act',
      emoji: '🔇',
      title: '治榜一纪念章',
      detail: `今晚亲手处置了谭道友：${chronicle.tanActions[0].summary}`,
      color: '#e76f51',
    });
  }

  if (chronicle.propChainEvents.includes('rain_stopped')) {
    raw.push({
      id: 'orn-snow',
      emoji: '❄️',
      title: '初雪水晶球',
      detail: '你在直播间隔空喊停圣诞夜雨，亲手迎来了今晚第一场雪。',
      color: '#8ecae6',
    });
  }

  if (chronicle.propChainEvents.includes('rocket_hit_tree')) {
    raw.push({
      id: 'orn-rocket',
      emoji: '🚀',
      title: '撞歪树的小火箭',
      detail: chronicle.treeFixedCount > 0
        ? '直播间超级火箭把圣诞树撞歪了，又被你淡定单手扶正。'
        : '直播间超级火箭轰的一声把角落圣诞树撞了个大斜角！',
      color: '#ff9f1c',
    });
  }

  if (chronicle.propChainEvents.includes('piggy_stole_dumpling')) {
    raw.push({
      id: 'orn-dumpling',
      emoji: '🥟',
      title: '被偷走的饺子',
      detail: '桌角那只小红猪当着全直播间的面偷叼走了一只热饺子！',
      color: '#fff3b0',
    });
  }

  for (const c of chronicle.callerRecords) {
    if (c.callerId === 'skeptic' && c.outcome !== 'skipped') {
      raw.push({
        id: 'orn-skeptic',
        emoji: '🔬',
        title: '理科生暗盒',
        detail: c.summary,
        color: '#a8dadc',
      });
    } else if (c.callerId === 'bicker' && c.outcome !== 'skipped') {
      raw.push({
        id: 'orn-bicker',
        emoji: '🍊',
        title: '圣诞小橘子',
        detail: c.summary,
        color: '#fb8500',
      });
    }
  }

  for (const s of chronicle.journeySouvenirs) {
    raw.push({
      id: `orn-souv-${s.stopId}`,
      emoji: s.stopId === 'la' ? '🎡' : s.stopId === 'london' ? '📚' : '🛷',
      title: s.item,
      detail: s.note,
      color: '#9ef7dc',
    });
  }

  if (chronicle.easter0617Found) {
    raw.push({
      id: 'orn-0617',
      emoji: '⭐',
      title: '0617 秘密星标',
      detail: '你触发了隐藏的 0617 暗号：从夏天的 06·17 一路走到了圣诞夜 12·24。',
      color: '#ffe66d',
    });
  }

  // Distribute anchored organically in a golden spiral around the 3D tree surface
  const total = Math.max(1, raw.length);
  return raw.map((item, idx) => {
    const t = (idx + 0.65) / (total + 0.4); // 0.12 .. 0.92 down the tree
    const y = TOP_Y + 46 + t * (TREE_HEIGHT - 86);
    const radius = TREE_WIDTH * ((y - TOP_Y) / TREE_HEIGHT) * 0.96 + 10;
    const angle = idx * 2.39996 + 0.5; // Golden angle spacing
    return {
      ...item,
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
      screenX: 0,
      screenY: 0,
      screenScale: 0,
    };
  });
}

/**
 * Generates Daxian's iconic silhouette points & starlight constellation lines:
 * tall rabbit ears, black Taoist hat, chunky square glasses, protruding eyes, and buck-tooth grin!
 */
function buildDaxianConstellationGeometry(): {
  points: Array<{ x: number; y: number; z: number; sprite: SpriteKey }>;
  edges: ConstellationEdge[];
} {
  const points: Array<{ x: number; y: number; z: number; sprite: SpriteKey }> = [];
  const edges: ConstellationEdge[] = [];

  const addPoly = (
    verts: Array<[number, number, number]>,
    closed: boolean,
    samplesPerSeg: number,
    sprite: SpriteKey,
    connectEdges = true
  ) => {
    const count = closed ? verts.length : verts.length - 1;
    for (let i = 0; i < count; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      if (connectEdges) edges.push({ a, b });
      for (let s = 0; s < samplesPerSeg; s++) {
        const u = s / samplesPerSeg;
        points.push({
          x: a[0] + (b[0] - a[0]) * u + (Math.random() - 0.5) * 4,
          y: a[1] + (b[1] - a[1]) * u + (Math.random() - 0.5) * 4,
          z: a[2] + (b[2] - a[2]) * u + (Math.random() - 0.5) * 6,
          sprite,
        });
      }
    }
  };

  // Left tall ear (iconic V-spread!)
  addPoly(
    [
      [-55, -75, 0],
      [-112, -215, 14],
      [-74, -238, 10],
      [-30, -96, 4],
    ],
    true,
    18,
    'cyan'
  );
  // Right tall ear
  addPoly(
    [
      [30, -96, 4],
      [74, -238, 10],
      [112, -215, 14],
      [55, -75, 0],
    ],
    true,
    18,
    'cyan'
  );
  // Taoist hat (trapezoid between ears)
  addPoly(
    [
      [-46, -86, 16],
      [-36, -152, 22],
      [36, -152, 22],
      [46, -86, 16],
    ],
    true,
    14,
    'gold'
  );
  // Taiji star dot on hat
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    points.push({ x: Math.cos(a) * 14, y: -120 + Math.sin(a) * 14, z: 26, sprite: 'white' });
  }
  // Giant chunky left glasses frame
  addPoly(
    [
      [-118, -42, 26],
      [-16, -42, 28],
      [-16, 42, 28],
      [-118, 42, 26],
    ],
    true,
    18,
    'gold'
  );
  // Giant chunky right glasses frame
  addPoly(
    [
      [16, -42, 28],
      [118, -42, 26],
      [118, 42, 26],
      [16, 42, 28],
    ],
    true,
    18,
    'gold'
  );
  // Glasses bridge
  addPoly(
    [
      [-16, -8, 28],
      [16, -8, 28],
    ],
    false,
    8,
    'gold'
  );
  // Protruding starry pupils
  for (const cx of [-66, 66]) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      points.push({ x: cx + Math.cos(a) * 14, y: Math.sin(a) * 14, z: 32, sprite: 'white' });
    }
  }
  // Cheeky wide open grin + buck teeth!
  addPoly(
    [
      [-68, 80, 12],
      [-40, 134, 8],
      [0, 148, 10],
      [40, 134, 8],
      [68, 80, 12],
      [0, 74, 14],
    ],
    true,
    14,
    'ruby'
  );
  // Two iconic buck teeth
  addPoly(
    [
      [-24, 76, 18],
      [-24, 102, 18],
      [-4, 102, 18],
      [-4, 76, 18],
    ],
    true,
    6,
    'white',
    false
  );
  addPoly(
    [
      [4, 76, 18],
      [4, 102, 18],
      [24, 102, 18],
      [24, 76, 18],
    ],
    true,
    6,
    'white',
    false
  );
  // Outer face halo contour
  addPoly(
    [
      [-104, -56, -8],
      [-114, 58, -6],
      [-68, 152, -4],
      [0, 174, -4],
      [68, 152, -4],
      [114, 58, -6],
      [104, -56, -8],
    ],
    false,
    12,
    'cyan',
    false
  );

  return { points, edges };
}

/**
 * Cinema-grade redesigned 3D Canvas Particle Morphing Engine for Act 10 & Permanent Mini-World.
 * Uses pre-rendered additive bokeh sprites for silky 60fps mobile bloom, real talisman pixel
 * sampling, 3D depth-sorted ornaments, helical silk light ribbons, and touch/drag interaction.
 */
export class ChristmasParticleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: Record<SpriteKey, HTMLCanvasElement>;
  private particles: GlowParticle[] = [];
  private ribbons: HelicalRibbon[] = [];
  private constellationEdges: ConstellationEdge[] = [];
  private ornaments: TreeMemoryOrnament[] = [];

  private width = 390;
  private height = 844;
  private dpr = 1;
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private destroyed = false;

  private mode: ParticleMorphMode = 'talisman';
  private prevMode: ParticleMorphMode = 'talisman';
  private transProgress = 1;
  private transDuration = 1.65;

  private rotY = 0;
  private rotX = 0.08;
  private targetRotY = 0;
  private targetRotX = 0.08;
  private autoSpin = true;
  private dragging = false;
  private lastPtrX = 0;
  private lastPtrY = 0;
  private dragMoved = 0;

  private touchSwirls: Array<{ x: number; y: number; r: number; alpha: number; color: string }> = [];
  private auroraBoost = 0;
  private opacity = 1;
  private unbindListeners: Array<() => void> = [];

  public onOrnamentClick?: (ornament: TreeMemoryOrnament) => void;
  public onInteractionBurst?: (x: number, y: number) => void;

  constructor(
    canvas: HTMLCanvasElement,
    chronicle: BroadcastChronicle,
    initialMode: ParticleMorphMode = 'talisman'
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize particle canvas 2D context');
    this.ctx = ctx;

    this.mode = initialMode;
    this.prevMode = initialMode;
    this.sprites = this.buildGlowSprites();
    this.ornaments = buildRealTreeOrnaments(chronicle);

    const constGeom = buildDaxianConstellationGeometry();
    this.constellationEdges = constGeom.edges;

    this.resize();
    this.initParticles(constGeom.points);
    this.initRibbons();
    this.bindPointerEvents();

    const latestTalisman =
      chronicle.drawnTalismans.length > 0
        ? chronicle.drawnTalismans[chronicle.drawnTalismans.length - 1].dataUrl
        : null;
    if (latestTalisman) {
      void this.loadTalismanIntoParticles(latestTalisman);
    }

    window.addEventListener('resize', this.resize);
  }

  public start(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (this.destroyed) return;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    this.unbindListeners.forEach((fn) => fn());
    this.unbindListeners = [];
  }

  public setMode(next: ParticleMorphMode, durationSec = 1.65): void {
    if (next === this.mode && this.transProgress >= 1) return;
    this.prevMode = this.mode;
    this.mode = next;
    this.transDuration = durationSec;
    this.transProgress = 0;
    if (next === 'daxian_constellation') {
      // Gently align front-facing so Daxian's iconic face & glasses read clearly!
      this.targetRotY = Math.round(this.targetRotY / (Math.PI * 2)) * (Math.PI * 2);
      this.targetRotX = 0.02;
    } else if (next === 'galaxy') {
      this.targetRotX = 0.42;
    } else {
      this.targetRotX = 0.08;
    }
  }

  public getMode(): ParticleMorphMode {
    return this.mode;
  }

  public setOpacity(alpha: number): void {
    this.opacity = Math.max(0, Math.min(1, alpha));
  }

  public setAuroraBoost(val: number): void {
    this.auroraBoost = Math.max(0, Math.min(1, val));
  }

  public triggerTouchMagic(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const cols = ['#7fffe0', '#ffe082', '#ffb3c6', '#a8dadc'];
    this.touchSwirls.push({
      x,
      y,
      r: 8,
      alpha: 0.9,
      color: cols[Math.floor(Math.random() * cols.length)],
    });
    this.onInteractionBurst?.(x, y);
  }

  public getOrnaments(): TreeMemoryOrnament[] {
    return this.ornaments;
  }

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(300, rect.width || window.innerWidth);
    this.height = Math.max(400, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  private buildGlowSprites(): Record<SpriteKey, HTMLCanvasElement> {
    const palette: Record<SpriteKey, [string, string, string]> = {
      gold: ['#fffbe6', '#ffd166', 'rgba(255, 180, 40, 0)'],
      emerald: ['#d8ffe6', '#2ecc71', 'rgba(20, 140, 80, 0)'],
      ruby: ['#ffe3e8', '#ff4d6d', 'rgba(210, 20, 50, 0)'],
      cyan: ['#eaffff', '#64dfdf', 'rgba(40, 210, 230, 0)'],
      white: ['#ffffff', '#e6f4ff', 'rgba(200, 230, 255, 0)'],
      cinnabar: ['#fff0cc', '#e63946', 'rgba(193, 18, 31, 0)'],
      violet: ['#f5e6ff', '#b388ff', 'rgba(130, 80, 240, 0)'],
    };
    const out = {} as Record<SpriteKey, HTMLCanvasElement>;
    (Object.keys(palette) as SpriteKey[]).forEach((k) => {
      const c = document.createElement('canvas');
      c.width = 48;
      c.height = 48;
      const gctx = c.getContext('2d')!;
      const [c0, c1, c2] = palette[k];
      const g = gctx.createRadialGradient(24, 24, 1, 24, 24, 23);
      g.addColorStop(0, c0);
      g.addColorStop(0.28, c1);
      g.addColorStop(0.65, c2);
      g.addColorStop(1, c2);
      gctx.fillStyle = g;
      gctx.fillRect(0, 0, 48, 48);
      out[k] = c;
    });
    return out;
  }

  private initParticles(
    constellationPts: Array<{ x: number; y: number; z: number; sprite: SpriteKey }>
  ): void {
    const count = 1750;
    this.particles = [];
    const boxSize = 210;
    const halfBox = boxSize / 2;

    for (let i = 0; i < count; i++) {
      const rand = Math.random();
      let kind: GlowParticle['kind'] = 'leaf';
      let baseSize = 7.5 + Math.random() * 5.5;
      let treeSprite: SpriteKey = 'emerald';

      if (rand > 0.965) {
        kind = 'bow';
        baseSize = 14 + Math.random() * 5;
        treeSprite = 'ruby';
      } else if (rand > 0.91) {
        kind = 'bell';
        baseSize = 12 + Math.random() * 5;
        treeSprite = 'gold';
      } else if (rand > 0.72) {
        kind = 'gold';
        baseSize = 9.5 + Math.random() * 5;
        treeSprite = Math.random() < 0.72 ? 'gold' : 'white';
      } else if (rand > 0.64) {
        kind = 'star';
        baseSize = 8 + Math.random() * 4;
        treeSprite = 'cyan';
      }

      // 1. Default talisman rectangle (replaced by real pixel samples as soon as image loads!)
      const u = (Math.random() - 0.5) * 190;
      const v = (Math.random() - 0.5) * 285;
      const isBorder = Math.abs(u) > 84 || Math.abs(v) > 130;
      const talSprite: SpriteKey = isBorder ? 'cinnabar' : Math.random() < 0.28 ? 'cinnabar' : 'gold';

      // 2. Layered sculptural pine-bough Christmas tree cone!
      const hNorm = Math.pow(Math.random(), 0.76); // Richer lower boughs
      const tierWave = 1 + 0.14 * Math.sin(hNorm * Math.PI * 12);
      const treeY = TOP_Y + hNorm * TREE_HEIGHT;
      const maxR = TREE_WIDTH * hNorm * tierWave;
      // Bias towards outer glowing mantle so tree looks lush & volumetric
      const radialFrac = kind === 'leaf' ? 0.35 + 0.65 * Math.pow(Math.random(), 0.45) : 0.85 + Math.random() * 0.18;
      const treeRadius = maxR * radialFrac;
      const treeAngle = Math.random() * Math.PI * 2;
      const treeX = Math.cos(treeAngle) * treeRadius;
      const treeZ = Math.sin(treeAngle) * treeRadius;

      // 3. 3-Arm Logarithmic Spiral Galaxy
      const arm = i % 3;
      const galRadius = 18 + Math.pow(Math.random(), 0.68) * 285;
      const galAngle = (arm * Math.PI * 2) / 3 + galRadius * 0.022 + (Math.random() - 0.5) * 0.55;
      const galY = (Math.random() - 0.5) * (64 * Math.exp(-galRadius / 150) + 12);
      const galX = Math.cos(galAngle) * galRadius;
      const galZ = Math.sin(galAngle) * galRadius;
      const galSprite: SpriteKey =
        galRadius < 65 ? 'gold' : Math.random() < 0.45 ? 'cyan' : Math.random() < 0.75 ? 'violet' : 'white';

      // 4. Daxian Constellation! (82% on crisp Daxian silhouette, 18% sparse outer starfield)
      let conX: number, conY: number, conZ: number;
      let conSprite: SpriteKey;
      const silCutoff = Math.floor(count * 0.82);
      if (i < silCutoff && constellationPts.length > 0) {
        const pt = constellationPts[i % constellationPts.length];
        conX = pt.x + (Math.random() - 0.5) * 3.2;
        conY = pt.y + (Math.random() - 0.5) * 3.2;
        conZ = pt.z + (Math.random() - 0.5) * 4.5;
        conSprite = pt.sprite;
      } else {
        // Sparse distant background starfield framing Daxian constellation
        const theta = Math.random() * Math.PI * 2;
        const dist = 210 + Math.random() * 145;
        conX = Math.cos(theta) * dist;
        conY = (Math.random() - 0.5) * 480;
        conZ = Math.sin(theta) * dist * 0.5 - 60;
        conSprite = Math.random() < 0.5 ? 'white' : 'cyan';
      }

      // 5. 3D Gift Box with golden cross-ribbon & bow
      let giftX = 0, giftY = 0, giftZ = 0;
      let giftSprite: SpriteKey = 'ruby';
      if (kind === 'bow' || i % 11 === 0) {
        const t = Math.random() * Math.PI * 2;
        giftX = 95 * Math.cos(t);
        giftZ = (95 * Math.sin(2 * t)) / 2;
        giftY = -halfBox - 22 + (Math.random() - 0.5) * 26;
        giftSprite = 'gold';
      } else {
        const face = i % 6;
        const fu = (Math.random() - 0.5) * boxSize;
        const fv = (Math.random() - 0.5) * boxSize;
        if (face === 0) { giftX = fu; giftY = fv; giftZ = halfBox; }
        else if (face === 1) { giftX = fu; giftY = fv; giftZ = -halfBox; }
        else if (face === 2) { giftX = halfBox; giftY = fu; giftZ = fv; }
        else if (face === 3) { giftX = -halfBox; giftY = fu; giftZ = fv; }
        else if (face === 4) { giftX = fu; giftY = halfBox; giftZ = fv; }
        else { giftX = fu; giftY = -halfBox; giftZ = fv; }
        if (Math.abs(giftX) < 26 || Math.abs(giftY) < 26 || Math.abs(giftZ) < 26) {
          giftSprite = 'gold';
        }
      }

      const startPos =
        this.mode === 'talisman'
          ? { x: u, y: v, z: (Math.random() - 0.5) * 14 }
          : this.mode === 'galaxy'
          ? { x: galX, y: galY, z: galZ }
          : { x: treeX, y: treeY, z: treeZ };

      this.particles.push({
        x: startPos.x,
        y: startPos.y,
        z: startPos.z,
        talX: u,
        talY: v,
        talZ: (Math.random() - 0.5) * 14,
        talSprite,
        treeX,
        treeY,
        treeZ,
        treeAngle,
        treeRadius,
        treeSprite,
        galX,
        galY,
        galZ,
        galRadius,
        galAngle,
        galSprite,
        conX,
        conY,
        conZ,
        conSprite,
        giftX,
        giftY,
        giftZ,
        giftSprite,
        baseSize,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 1.8 + Math.random() * 3.2,
        stagger: (treeY - TOP_Y) / TREE_HEIGHT,
        spinSpeed: 0.25 + Math.random() * 0.45,
        kind,
      });
    }
  }

  private initRibbons(): void {
    this.ribbons = [];
    for (let i = 0; i < 10; i++) {
      this.ribbons.push({
        y: BOTTOM_Y - (i / 10) * TREE_HEIGHT,
        angle: (i / 10) * Math.PI * 4,
        speedY: 75 + Math.random() * 35,
        speedA: 2.1 + Math.random() * 0.6,
        hueBase: i % 2 === 0 ? 44 : 168,
        trail: [],
      });
    }
  }

  /**
   * Samples the player's REAL hand-drawn talisman canvas pixels so her exact cinnabar calligraphy
   * & gold parchment dissolve directly into luminous 3D particles!
   */
  public async loadTalismanIntoParticles(dataUrl: string): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const sw = 80;
          const sh = 120;
          const off = document.createElement('canvas');
          off.width = sw;
          off.height = sh;
          const octx = off.getContext('2d')!;
          octx.drawImage(img, 0, 0, sw, sh);
          const data = octx.getImageData(0, 0, sw, sh).data;

          const inkPts: Array<{ x: number; y: number; sprite: SpriteKey }> = [];
          const paperPts: Array<{ x: number; y: number; sprite: SpriteKey }> = [];

          for (let py = 0; py < sh; py += 1) {
            for (let px = 0; px < sw; px += 1) {
              const idx = (py * sw + px) * 4;
              const r = data[idx];
              const g = data[idx + 1];
              const b = data[idx + 2];
              const a = data[idx + 3];
              if (a < 100) continue;
              const wx = ((px / sw) - 0.5) * 200;
              const wy = ((py / sh) - 0.5) * 300;
              // Detect player's cinnabar-red ink strokes & red seal!
              const isCinnabar = r > 145 && g < 95 && b < 90;
              if (isCinnabar) {
                inkPts.push({ x: wx, y: wy, sprite: 'cinnabar' });
              } else if ((px + py) % 2 === 0) {
                paperPts.push({ x: wx, y: wy, sprite: 'gold' });
              }
            }
          }

          // Assign ~55% of particles to player's real red brush strokes so her handwriting shines unmistakably!
          const inkCount = Math.min(Math.floor(this.particles.length * 0.58), Math.max(inkPts.length, 0));
          for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            if (i < inkCount && inkPts.length > 0) {
              const pt = inkPts[Math.floor((i / Math.max(1, inkCount)) * inkPts.length)];
              p.talX = pt.x + (Math.random() - 0.5) * 2.5;
              p.talY = pt.y + (Math.random() - 0.5) * 2.5;
              p.talZ = 10 + (Math.random() - 0.5) * 6;
              p.talSprite = 'cinnabar';
            } else if (paperPts.length > 0) {
              const pt = paperPts[Math.floor(Math.random() * paperPts.length)];
              p.talX = pt.x + (Math.random() - 0.5) * 3.5;
              p.talY = pt.y + (Math.random() - 0.5) * 3.5;
              p.talZ = (Math.random() - 0.5) * 10;
              p.talSprite = 'gold';
            }
            if (this.mode === 'talisman' && this.transProgress >= 1) {
              p.x = p.talX;
              p.y = p.talY;
              p.z = p.talZ;
            }
          }
        } catch {
          // Graceful fallback to default talisman shape
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = dataUrl;
    });
  }

  private bindPointerEvents(): void {
    const onDown = (e: PointerEvent) => {
      this.dragging = true;
      this.dragMoved = 0;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPtrX;
      const dy = e.clientY - this.lastPtrY;
      this.dragMoved += Math.hypot(dx, dy);
      this.targetRotY += dx * 0.0085;
      this.targetRotX = Math.max(-0.65, Math.min(0.75, this.targetRotX + dy * 0.006));
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      if (this.dragMoved > 14 && Math.random() < 0.35) {
        this.triggerTouchMagic(e.clientX, e.clientY);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (this.dragMoved < 14) {
        // Check if player tapped a real 3D Memory Ornament on the tree!
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        if (this.mode === 'tree') {
          let best: TreeMemoryOrnament | null = null;
          let bestDist = 30;
          for (const orn of this.ornaments) {
            if (orn.screenScale <= 0) continue;
            const d = Math.hypot(x - orn.screenX, y - orn.screenY);
            if (d < bestDist) {
              bestDist = d;
              best = orn;
            }
          }
          if (best) {
            this.triggerTouchMagic(e.clientX, e.clientY);
            this.onOrnamentClick?.(best);
            return;
          }
        }
        this.triggerTouchMagic(e.clientX, e.clientY);
      }
    };

    this.canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    this.unbindListeners.push(() => {
      this.canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    });
  }

  private rotate3D(x: number, y: number, z: number): { x: number; y: number; z: number } {
    const cosY = Math.cos(this.rotY);
    const sinY = Math.sin(this.rotY);
    const x1 = x * cosY - z * sinY;
    const z1 = z * cosY + x * sinY;

    const cosX = Math.cos(this.rotX);
    const sinX = Math.sin(this.rotX);
    const y1 = y * cosX - z1 * sinX;
    const z2 = z1 * cosX + y * sinX;
    return { x: x1, y: y1, z: z2 };
  }

  private targetForMode(
    p: GlowParticle,
    m: ParticleMorphMode
  ): { x: number; y: number; z: number; sprite: SpriteKey } {
    if (m === 'talisman') {
      const floatY = Math.sin(this.elapsed * 2.1 + p.talX * 0.02) * 5;
      return { x: p.talX, y: p.talY + floatY, z: p.talZ, sprite: p.talSprite };
    }
    if (m === 'tree') {
      const a = p.treeAngle + this.elapsed * p.spinSpeed * 0.25;
      return {
        x: Math.cos(a) * p.treeRadius,
        y: p.treeY,
        z: Math.sin(a) * p.treeRadius,
        sprite: p.treeSprite,
      };
    }
    if (m === 'galaxy') {
      const a = p.galAngle + this.elapsed * (0.28 + 32 / (p.galRadius + 40));
      return {
        x: Math.cos(a) * p.galRadius,
        y: p.galY + Math.sin(this.elapsed * 1.4 + p.galRadius * 0.04) * 5,
        z: Math.sin(a) * p.galRadius,
        sprite: p.galSprite,
      };
    }
    if (m === 'daxian_constellation') {
      const bob = Math.sin(this.elapsed * 1.7 + p.twinklePhase) * 3;
      return { x: p.conX, y: p.conY + bob, z: p.conZ, sprite: p.conSprite };
    }
    return { x: p.giftX, y: p.giftY, z: p.giftZ, sprite: p.giftSprite };
  }

  private update(dt: number): void {
    if (this.transProgress < 1) {
      this.transProgress = Math.min(1, this.transProgress + dt / this.transDuration);
    }

    if (!this.dragging && this.autoSpin) {
      const speed =
        this.mode === 'daxian_constellation'
          ? Math.sin(this.elapsed * 0.55) * 0.0022
          : this.mode === 'talisman'
          ? Math.sin(this.elapsed * 0.8) * 0.0035
          : this.mode === 'galaxy'
          ? 0.0045
          : 0.006;
      this.targetRotY += speed;
    }
    this.rotY += (this.targetRotY - this.rotY) * Math.min(1, dt * 6);
    this.rotX += (this.targetRotX - this.rotX) * Math.min(1, dt * 6);

    const baseBlend = this.transProgress;
    const lerp = Math.min(1, dt * 11);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const fromT = this.targetForMode(p, this.prevMode);
      const toT = this.targetForMode(p, this.mode);
      // Staggered wave morph from bottom to top for dramatic rising particle flow!
      const localT = smoothstep((baseBlend * 1.35) - (1 - p.stagger) * 0.35);
      // Swirling vortex lift mid-transition!
      const swirlArc = Math.sin(localT * Math.PI) * 38;
      const tx = fromT.x + (toT.x - fromT.x) * localT + Math.cos(this.elapsed * 3 + i) * swirlArc * 0.35;
      const ty = fromT.y + (toT.y - fromT.y) * localT - swirlArc * 0.4;
      const tz = fromT.z + (toT.z - fromT.z) * localT + Math.sin(this.elapsed * 3 + i) * swirlArc * 0.35;

      p.x += (tx - p.x) * lerp;
      p.y += (ty - p.y) * lerp;
      p.z += (tz - p.z) * lerp;
    }

    // Update luminous helical silk ribbons (visible in tree & galaxy modes)
    const showRibbons = this.mode === 'tree' || this.mode === 'galaxy';
    for (const r of this.ribbons) {
      if (!showRibbons) {
        if (r.trail.length > 0) r.trail.shift();
        continue;
      }
      r.y -= r.speedY * dt;
      r.angle += r.speedA * dt;
      if (r.y < TOP_Y - 25) {
        r.y = BOTTOM_Y + 10;
        r.trail = [];
      }
      const normH = Math.max(0.05, (r.y - TOP_Y) / TREE_HEIGHT);
      const rad = TREE_WIDTH * normH + 18;
      r.trail.push({
        x: Math.cos(r.angle) * rad,
        y: r.y,
        z: Math.sin(r.angle) * rad,
      });
      if (r.trail.length > 34) r.trail.shift();
    }

    // Update touch ripples
    for (let i = this.touchSwirls.length - 1; i >= 0; i--) {
      const s = this.touchSwirls[i];
      s.r += dt * 155;
      s.alpha -= dt * 1.15;
      if (s.alpha <= 0) this.touchSwirls.splice(i, 1);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (this.opacity <= 0.01) return;

    const cx = this.width * 0.5;
    const cy = this.height * 0.44;
    const scaleFit = Math.min(this.width / 410, this.height / 760);

    ctx.save();
    ctx.globalAlpha = this.opacity;

    // 1. Live luminous aurora curtain shimmer behind particles
    if (this.auroraBoost > 0.02 || this.mode === 'tree' || this.mode === 'galaxy') {
      const aStrength = Math.max(this.auroraBoost * 0.34, 0.14);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 2; b++) {
        ctx.beginPath();
        for (let x = 0; x <= this.width; x += 24) {
          const y =
            this.height * (0.2 + b * 0.09) +
            Math.sin(x * 0.014 + this.elapsed * (0.9 + b * 0.4)) * 26;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          b === 0
            ? `rgba(100, 250, 215, ${aStrength})`
            : `rgba(255, 215, 110, ${aStrength * 0.72})`;
        ctx.lineWidth = 46;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Constellation starlight lines (only in Daxian Constellation mode!)
    if (this.mode === 'daxian_constellation' && this.transProgress > 0.35) {
      const lineAlpha = smoothstep((this.transProgress - 0.35) / 0.65) * 0.78;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 232, 158, ${lineAlpha})`;
      ctx.lineWidth = 2.0;
      for (const e of this.constellationEdges) {
        const pa = this.rotate3D(e.a[0], e.a[1], e.a[2]);
        const pb = this.rotate3D(e.b[0], e.b[1], e.b[2]);
        const sa = FOV / (FOV + pa.z);
        const sb = FOV / (FOV + pb.z);
        if (sa > 0 && sb > 0) {
          ctx.beginPath();
          ctx.moveTo(cx + pa.x * sa * scaleFit, cy + pa.y * sa * scaleFit);
          ctx.lineTo(cx + pb.x * sb * scaleFit, cy + pb.y * sb * scaleFit);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3. Flowing 3D Helical Silk Light Ribbons (subtle in constellation mode so silhouette stays crisp!)
    if (this.mode !== 'daxian_constellation') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const r of this.ribbons) {
        if (r.trail.length < 2) continue;
        ctx.beginPath();
        let started = false;
        let lastS = 1;
        for (const pt of r.trail) {
          const rp = this.rotate3D(pt.x, pt.y, pt.z);
          const s = FOV / (FOV + rp.z);
          if (s <= 0) continue;
          const sx = cx + rp.x * s * scaleFit;
          const sy = cy + rp.y * s * scaleFit;
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else {
            ctx.lineTo(sx, sy);
          }
          lastS = s;
        }
        ctx.strokeStyle = `hsla(${r.hueBase}, 100%, 74%, 0.42)`;
        ctx.lineWidth = Math.max(1.5, 4.2 * lastS * scaleFit);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Additive Pre-Rendered Bokeh Glow Particles (buttery 60fps cinema bloom!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const useToSprite = this.transProgress > 0.45;
    const activeMode = useToSprite ? this.mode : this.prevMode;
    const modeSizeMul =
      activeMode === 'daxian_constellation' ? 0.42 : activeMode === 'talisman' ? 0.68 : 1.0;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const rp = this.rotate3D(p.x, p.y, p.z);
      const s = FOV / (FOV + rp.z);
      if (s <= 0.1 || rp.z < -FOV + 40) continue;

      const sx = cx + rp.x * s * scaleFit;
      const sy = cy + rp.y * s * scaleFit;
      if (sx < -40 || sx > this.width + 40 || sy < -40 || sy > this.height + 40) continue;

      const twinkle = 0.65 + 0.35 * Math.sin(this.elapsed * p.twinkleSpeed + p.twinklePhase);
      const depthAlpha = Math.max(0.25, Math.min(1, s * 0.95));
      const sz = p.baseSize * modeSizeMul * s * scaleFit * (0.85 + twinkle * 0.3);

      const spriteKey =
        activeMode === 'talisman'
          ? p.talSprite
          : activeMode === 'tree'
          ? p.treeSprite
          : activeMode === 'galaxy'
          ? p.galSprite
          : activeMode === 'daxian_constellation'
          ? p.conSprite
          : p.giftSprite;

      ctx.globalAlpha = this.opacity * depthAlpha * twinkle;
      ctx.drawImage(this.sprites[spriteKey], sx - sz, sy - sz, sz * 2, sz * 2);
    }
    ctx.restore();

    // 5. Radiant Multi-Layer Bethlehem Star Topper (tree & galaxy modes)
    if (this.mode === 'tree' || this.mode === 'galaxy') {
      const rp = this.rotate3D(0, TOP_Y - 12, 0);
      const s = FOV / (FOV + rp.z);
      if (s > 0) {
        const sx = cx + rp.x * s * scaleFit;
        const sy = cy + rp.y * s * scaleFit;
        const pulse = 1 + 0.14 * Math.sin(this.elapsed * 3.6);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 48 * s * scaleFit * pulse);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.25, this.mode === 'galaxy' ? '#9ef7ff' : '#ffe066');
        g.addColorStop(1, 'rgba(255, 215, 90, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, 48 * s * scaleFit * pulse, 0, Math.PI * 2);
        ctx.fill();

        // Crisp 4-point star flare cross
        ctx.strokeStyle = '#fffbe6';
        ctx.lineWidth = 2.2;
        const arm = 26 * s * scaleFit * pulse;
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy);
        ctx.lineTo(sx + arm, sy);
        ctx.moveTo(sx, sy - arm * 1.25);
        ctx.lineTo(sx, sy + arm * 1.25);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Interactive Real-Memory Ornaments anchored in 3D on the Christmas Tree!
    if (this.mode === 'tree' && this.transProgress > 0.5) {
      const ornAlpha = smoothstep((this.transProgress - 0.5) / 0.5) * this.opacity;
      const projected = this.ornaments
        .map((orn) => {
          const rp = this.rotate3D(orn.x, orn.y, orn.z);
          const s = FOV / (FOV + rp.z);
          orn.screenX = cx + rp.x * s * scaleFit;
          orn.screenY = cy + rp.y * s * scaleFit;
          orn.screenScale = s > 0 ? s : 0;
          return { orn, z: rp.z };
        })
        .sort((a, b) => b.z - a.z);

      for (const { orn } of projected) {
        if (orn.screenScale <= 0.25) continue;
        const r = Math.max(13, 18 * orn.screenScale * scaleFit);
        ctx.save();
        ctx.globalAlpha = ornAlpha * Math.min(1, orn.screenScale * 1.1);
        const halo = ctx.createRadialGradient(orn.screenX, orn.screenY, 2, orn.screenX, orn.screenY, r * 1.65);
        halo.addColorStop(0, orn.color);
        halo.addColorStop(1, 'rgba(255, 215, 100, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(orn.screenX, orn.screenY, r * 1.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(26, 14, 10, 0.84)';
        ctx.strokeStyle = orn.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(orn.screenX, orn.screenY, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = `${Math.round(r * 1.05)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(orn.emoji, orn.screenX, orn.screenY + 1);
        ctx.restore();
      }
    }

    // 7. Interactive Touch Magic Ripples
    for (const s of this.touchSwirls) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, s.alpha) * this.opacity;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
}
