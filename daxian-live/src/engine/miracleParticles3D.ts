import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ASSETS } from '../game/assets';

export type MiracleStageId = 'talisman' | 'galaxy' | 'constellation' | 'tree' | 'gift' | 'supernova';
export type MiraclePaletteId = 'classic' | 'aurora' | 'champagne' | 'rose';

export interface OrnamentSpec {
  id: string;
  label: string;
  url: string;
}

export interface ConstellationStar2D {
  index: number;
  x: number;
  y: number;
  lit: boolean;
}

export interface MiracleEngineOptions {
  talismanUrl?: string | null;
  initialStage?: MiracleStageId;
  palette?: MiraclePaletteId;
  onConstellationProgress?: (litCount: number, total: number, completed: boolean) => void;
}

// Bunny ears, Daoist cap, softer cheeks and the signature glasses.
// iconic rounded-square glasses anchor stars, buck teeth + cheeky tongue arc!
const DAXIAN_CONSTELLATION_PTS: Array<[number, number, number]> = [
  // Left bunny ear (0..3)
  [-0.68, 1.40, 0.08],
  [-1.08, 2.74, -0.02], // 1: Hero left ear peak
  [-0.64, 2.86, 0.04],  // 2: Hero left ear inner tip
  [-0.36, 1.56, 0.08],
  // Right bunny ear (4..7)
  [0.36, 1.56, 0.08],
  [0.64, 2.86, 0.04],   // 5: Hero right ear inner tip
  [1.08, 2.74, -0.02],  // 6: Hero right ear peak
  [0.68, 1.40, 0.08],
  // Centered Daoist tall cap + jade crest (8..12)
  [-0.38, 1.58, 0.12],
  [-0.30, 2.18, 0.14],
  [0.00, 2.36, 0.16],   // 10: Hero Daoist cap peak
  [0.30, 2.18, 0.14],
  [0.38, 1.58, 0.12],
  // Wide bunny cheeks & chin contour (13..15)
  [1.16, 0.42, 0.06],   // 13: Hero right cheek
  [0.00, -0.86, 0.12],  // 14: Hero chin
  [-1.16, 0.42, 0.06],  // 15: Hero left cheek
  // Iconic rounded-square glasses (temple, center irises, bridge) (16..21)
  [-0.90, 0.50, 0.24],  // 16: Hero left temple
  [-0.51, 0.44, 0.26],  // 17: Hero left cyan iris center
  [-0.14, 0.52, 0.26],
  [0.14, 0.52, 0.26],
  [0.51, 0.44, 0.26],   // 20: Hero right cyan iris center
  [0.90, 0.50, 0.24],   // 21: Hero right temple
  // Cheeky smile + signature buck teeth & sticking tongue apex (22..24)
  [-0.40, -0.22, 0.18],
  [0.06, -0.48, 0.20],  // 23: Hero cheeky sticking tongue star
  [0.40, -0.22, 0.18],
  [0.84, -0.48, 0.09], // Lower cheeks soften the former pointed diamond face
  [-0.84, -0.48, 0.09],
];

const HERO_CONSTELLATION_STARS = new Set<number>([1, 2, 5, 6, 10, 13, 14, 15, 16, 17, 20, 21, 23]);

const DAXIAN_CONSTELLATION_EDGES: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], // Left ear
  [4, 5], [5, 6], [6, 7], // Right ear
  [3, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 4], [8, 12], // Daoist cap
  [7, 13], [13, 25], [25, 14], [14, 26], [26, 15], [15, 0], // Plush face contour
  [16, 18], [18, 19], [19, 21], // Top brow frame + bridge
  [22, 24], [22, 23], [23, 24], // Smile + tongue arc
];

// Dual-pass GPU particle budget:
// - BODY_COUNT (NormalBlending): saturated lush volumetric emerald pine boughs, ruby velvet gift, deep sapphire/amethyst nebula
// - SPARKLE_COUNT (AdditiveBlending): blazing liquid-gold helical garlands, 4-point cinema star baubles, radiant crown star, magic rings
const BODY_COUNT = 9200;
const SPARKLE_COUNT = 4400;
const BG_STAR_COUNT = 1500;

interface PaletteDef {
  foliageA: [number, number, number];
  foliageB: [number, number, number];
  frost: [number, number, number];
  ribbonA: [number, number, number];
  ribbonB: [number, number, number];
  accentA: [number, number, number];
  accentB: [number, number, number];
  auraHex: number;
  starHex: number;
}

const PALETTE_CONFIG: Record<MiraclePaletteId, PaletteDef> = {
  classic: {
    foliageA: [0.04, 0.38, 0.24],
    foliageB: [0.18, 0.84, 0.54],
    frost: [0.74, 0.94, 0.96],
    ribbonA: [1.0, 0.82, 0.30],
    ribbonB: [1.0, 0.52, 0.24],
    accentA: [1.0, 0.20, 0.30],
    accentB: [0.36, 0.84, 1.0],
    auraHex: 0x0c5e40,
    starHex: 0xffd768,
  },
  aurora: {
    foliageA: [0.05, 0.30, 0.64],
    foliageB: [0.22, 0.88, 0.92],
    frost: [0.80, 0.96, 1.0],
    ribbonA: [0.74, 0.96, 1.0],
    ribbonB: [0.64, 0.44, 1.0],
    accentA: [1.0, 0.84, 0.42],
    accentB: [0.46, 1.0, 0.82],
    auraHex: 0x0d4f7a,
    starHex: 0xb6f2ff,
  },
  champagne: {
    foliageA: [0.54, 0.36, 0.12],
    foliageB: [0.96, 0.80, 0.44],
    frost: [1.0, 0.95, 0.80],
    ribbonA: [1.0, 0.95, 0.72],
    ribbonB: [1.0, 0.62, 0.24],
    accentA: [1.0, 0.44, 0.28],
    accentB: [1.0, 0.90, 0.58],
    auraHex: 0x6b4512,
    starHex: 0xffe48c,
  },
  rose: {
    foliageA: [0.56, 0.16, 0.36],
    foliageB: [0.96, 0.58, 0.76],
    frost: [1.0, 0.88, 0.94],
    ribbonA: [1.0, 0.86, 0.50],
    ribbonB: [1.0, 0.44, 0.72],
    accentA: [0.58, 0.92, 1.0],
    accentB: [1.0, 0.88, 0.56],
    auraHex: 0x69183f,
    starHex: 0xffd0e4,
  },
};

// ==================== PASS A: SATURATED VOLUMETRIC BODY PARTICLES (NormalBlending) ====================
// Never blows out to white even at high density; view-space depth shading creates instant 3D sculptural relief!

const BODY_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uPixelRatio;
  uniform float uSwirlPower;
  uniform float uCamZ;
  uniform vec3 uPointer3D;
  uniform float uPointerActive;
  uniform float uSupernova;

  attribute vec3 aTargetPos;
  attribute vec3 aColorA;
  attribute vec3 aColorB;
  attribute float aSize;
  attribute float aPhase;
  attribute float aAlpha;

  varying vec3 vColor;
  varying float vAlpha;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  }

  void main() {
    float delay = aPhase * 0.20;
    float localT = clamp((uMorph - delay) / (1.0 - 0.20), 0.0, 1.0);
    float ease = easeInOutCubic(localT);

    vec3 pos = mix(position, aTargetPos, ease);

    float midArc = sin(ease * 3.14159265);
    float swirlAng = midArc * uSwirlPower * (0.55 + aPhase * 0.85);
    float cs = cos(swirlAng);
    float sn = sin(swirlAng);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
    pos.y += midArc * (aPhase - 0.5) * 0.65;

    // Subtle living breeze breathing
    pos.x += sin(uTime * 1.1 + pos.y * 1.6 + aPhase * 6.2831) * 0.022;
    pos.y += cos(uTime * 0.9 + pos.x * 1.5 + aPhase * 6.2831) * 0.018;
    pos.z += sin(uTime * 1.0 + pos.z * 1.5 + aPhase * 6.2831) * 0.022;

    if (uSupernova > 0.001) {
      vec3 dir = normalize(pos + vec3(0.0001, 0.0002, 0.0001));
      pos += dir * uSupernova * (1.4 + aPhase * 3.2);
    }

    float pointerBoost = 0.0;
    if (uPointerActive > 0.01) {
      vec3 diff = pos - uPointer3D;
      float dist = length(diff);
      float radius = 1.48;
      if (dist < radius) {
        float strength = (1.0 - dist / radius);
        strength = strength * strength * uPointerActive;
        vec3 pushDir = normalize(diff + vec3(0.001));
        vec3 tangent = normalize(vec3(-pushDir.z, 0.35, pushDir.x));
        pos += (pushDir * 0.58 + tangent * 0.44) * strength;
        pointerBoost = strength * 0.9;
      }
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // 3D volumetric depth relief: front-facing boughs shine brightly, far back falls into lush shadow!
    float relZ = mvPosition.z + uCamZ; // +2.5 front .. -2.5 back
    float depthShade = clamp(0.42 + (relZ + 2.4) / 4.4 * 0.72, 0.34, 1.14);

    vec3 col = mix(aColorA, aColorB, ease);
    float shimmer = 0.86 + 0.14 * sin(uTime * (2.0 + aPhase * 3.0) + aPhase * 22.0);
    col = col * depthShade * shimmer + vec3(0.32, 0.24, 0.08) * pointerBoost;

    float perspectiveSize = aSize * uPixelRatio * (1.0 + pointerBoost * 0.5);
    gl_PointSize = clamp(perspectiveSize * (5.8 / max(1.8, -mvPosition.z)), 2.2, 24.0);

    vColor = col;
    vAlpha = clamp(aAlpha * (0.68 + 0.32 * depthShade) + pointerBoost * 0.2, 0.0, 0.95);
  }
`;

const BODY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Velvety luminous pine-jewel droplet (keeps rich emerald/ruby/sapphire saturation!)
    float core = exp(-d * d * 18.0);
    float body = smoothstep(0.5, 0.08, d);
    vec3 col = vColor * (0.72 + core * 0.46);
    float alpha = body * vAlpha;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ==================== PASS B: HDR ADDITIVE GOLDEN GARLANDS & CINEMA STAR SPARKLES ====================

const SPARKLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uPixelRatio;
  uniform float uSwirlPower;
  uniform float uCamZ;
  uniform vec3 uPointer3D;
  uniform float uPointerActive;
  uniform float uSupernova;

  attribute vec3 aTargetPos;
  attribute vec3 aColorA;
  attribute vec3 aColorB;
  attribute float aSize;
  attribute float aPhase;
  attribute float aRole; // 0.35 = soft glow/ring, 0.62 = helical golden garland wave, 0.95 = 4-point hero jewel/star

  varying vec3 vColor;
  varying float vAlpha;
  varying float vRole;
  varying float vTwinkle;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  }

  void main() {
    float delay = aPhase * 0.22;
    float localT = clamp((uMorph - delay) / (1.0 - 0.22), 0.0, 1.0);
    float ease = easeInOutCubic(localT);

    vec3 pos = mix(position, aTargetPos, ease);

    float midArc = sin(ease * 3.14159265);
    float swirlAng = midArc * uSwirlPower * (0.60 + aPhase * 0.90);
    float cs = cos(swirlAng);
    float sn = sin(swirlAng);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
    pos.y += midArc * (aPhase - 0.5) * 0.75;

    pos.x += sin(uTime * 1.25 + pos.y * 1.8 + aPhase * 6.2831) * 0.028;
    pos.y += cos(uTime * 1.05 + pos.x * 1.6 + aPhase * 6.2831) * 0.024;
    pos.z += sin(uTime * 1.15 + pos.z * 1.7 + aPhase * 6.2831) * 0.028;

    if (uSupernova > 0.001) {
      vec3 dir = normalize(pos + vec3(0.0001, 0.0002, 0.0001));
      pos += dir * uSupernova * (1.6 + aPhase * 3.8);
      pos.y += uSupernova * (0.45 - aPhase * 0.5);
    }

    float pointerBoost = 0.0;
    if (uPointerActive > 0.01) {
      vec3 diff = pos - uPointer3D;
      float dist = length(diff);
      float radius = 1.52;
      if (dist < radius) {
        float strength = (1.0 - dist / radius);
        strength = strength * strength * uPointerActive;
        vec3 pushDir = normalize(diff + vec3(0.001));
        vec3 tangent = normalize(vec3(-pushDir.z, 0.35, pushDir.x));
        pos += (pushDir * 0.62 + tangent * 0.48) * strength;
        pointerBoost = strength * 1.0;
      }
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float relZ = mvPosition.z + uCamZ;
    float depthFade = clamp(0.45 + (relZ + 2.5) / 4.6 * 0.65, 0.36, 1.12);

    vec3 col = mix(aColorA, aColorB, ease);
    float twinkle = 0.55 + 0.45 * sin(uTime * (2.4 + aPhase * 4.2) + aPhase * 33.0);

    // Traveling liquid-gold wave climbing up the helical Christmas garlands!
    if (aRole > 0.50 && aRole < 0.80) {
      float wave = pow(0.5 + 0.5 * sin(uTime * 3.1 - pos.y * 2.4 + aPhase * 2.2), 2.5);
      col *= (0.78 + wave * 0.88);
    } else {
      col *= (0.80 + twinkle * 0.38);
    }
    col = col * depthFade + vec3(0.45, 0.34, 0.14) * pointerBoost;

    float perspectiveSize = aSize * uPixelRatio * (1.0 + pointerBoost * 0.65);
    gl_PointSize = clamp(perspectiveSize * (5.8 / max(1.8, -mvPosition.z)), 1.8, 34.0);

    float roleAlpha = mix(0.38, 0.96, smoothstep(0.20, 0.95, aRole));
    vAlpha = clamp(roleAlpha * (0.76 + twinkle * 0.28) * depthFade + pointerBoost * 0.35, 0.12, 1.0);
    vColor = col;
    vRole = aRole;
    vTwinkle = twinkle;
  }
`;

const SPARKLE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRole;
  varying float vTwinkle;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 42.0);
    float halo = exp(-d * d * 9.5) * 0.32;
    float shape = core + halo;

    // Optical 4-point cinema star diffraction cross on hero baubles, crown star & diamond stars
    if (vRole > 0.82) {
      float rayX = exp(-abs(uv.y) * 30.0) * exp(-abs(uv.x) * 4.8);
      float rayY = exp(-abs(uv.x) * 30.0) * exp(-abs(uv.y) * 4.8);
      shape += (rayX + rayY) * (0.52 + 0.30 * vTwinkle);
    }

    float energy = mix(0.68, 1.48, smoothstep(0.25, 0.95, vRole));
    vec3 finalCol = vColor * energy * (0.72 + core * 0.72);
    float alpha = clamp(shape * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

interface BodyBuf {
  pos: Float32Array;
  col: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
}

interface PortraitSample {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
}

interface SparkleBuf {
  pos: Float32Array;
  col: Float32Array;
  size: Float32Array;
  role: Float32Array;
}

/**
 * Flagship Dual-Pass Three.js WebGL2 + Custom GLSL + HDR UnrealBloom 3D Particle Engine.
 *
 * Dual-Pass GPU Rendering Architecture:
 * - Pass A (9,200 NormalBlending volumetric depth-shaded particles): Rich, lush, saturated emerald-jade pine boughs,
 *   ruby-velvet gift body, and deep sapphire-amethyst Milky Way arms that NEVER wash out to white!
 * - Pass B (4,400 AdditiveBlending HDR sparkles): Blazing liquid-gold double-helix garlands, 4-point cinema star
 *   jewel baubles, radiant 5-point Golden Crown Star, luminous concentric magic rings, and Daxian constellation stars!
 * - Soft volumetric radial aura sprites (zero flat polygon edges!) + 9 proportionate Pixar-3D ornaments with
 *   smooth 3D front-vs-back parallax depth shading!
 */
export class MiracleParticles3DEngine {
  private container: HTMLElement;
  private opts: MiracleEngineOptions;

  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private worldGroup: THREE.Group | null = null;
  private ornamentGroup: THREE.Group | null = null;

  // Soft volumetric glow sprites (zero geometric polygon seams!)
  private glowTex: THREE.CanvasTexture | null = null;
  private treeAuraGroup: THREE.Group | null = null;
  private treeHeartAuraMat: THREE.SpriteMaterial | null = null;
  private treeStarAuraMat: THREE.SpriteMaterial | null = null;
  private galaxyAuraSprite: THREE.Sprite | null = null;
  private giftAuraSprite: THREE.Sprite | null = null;

  // Dual GPU particle clouds
  private bodyPoints: THREE.Points | null = null;
  private bodyGeo: THREE.BufferGeometry | null = null;
  private bodyMat: THREE.ShaderMaterial | null = null;

  private sparklePoints: THREE.Points | null = null;
  private sparkleGeo: THREE.BufferGeometry | null = null;
  private sparkleMat: THREE.ShaderMaterial | null = null;

  // Constellation crisp celestial map overlay
  private constellationGroup: THREE.Group | null = null;
  private constellationLineGeo: THREE.BufferGeometry | null = null;
  private constellationLineMat: THREE.LineBasicMaterial | null = null;
  private starRingMesh: THREE.Group | null = null;
  private glassesGroup: THREE.Group | null = null;
  private cascadeRunning = false;

  // Grounded Alpine winter-to-spring backdrop planes
  private nightBackdropMesh: THREE.Mesh | null = null;
  private valleyPortalMesh: THREE.Mesh | null = null;
  private valleyPortalMat: THREE.MeshBasicMaterial | null = null;

  private bgPoints: THREE.Points | null = null;
  private fallbackCanvas: HTMLCanvasElement | null = null;
  private webglAvailable = true;

  private bodyFormations: Record<MiracleStageId, BodyBuf> | null = null;
  private sparkleFormations: Record<MiracleStageId, SparkleBuf> | null = null;
  private currentStage: MiracleStageId = 'talisman';
  private palette: MiraclePaletteId = 'classic';

  private camZ = 11.4;
  private morphProgress = 1;
  private morphStartMs = 0;
  private morphDurationMs = 1350;
  private supernovaAmt = 0;
  private supernovaActive = false;
  private elapsed = 0;
  private rafId = 0;
  private lastTime = 0;
  private destroyed = false;

  private rotY = 0;
  private rotVelY = 0;
  private rotX = 0.08;
  private autoRotateSpeed = 0.34;
  private dragging = false;
  private pointerId = -1;
  private lastPx = 0;
  private lastPy = 0;
  private dragTotal = 0;
  private pointer3D = new THREE.Vector3(0, 0, 0);
  private pointerActive = 0;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private tmpWorldPos = new THREE.Vector3();

  private litStars = new Set<number>();
  private constellationDone = false;
  private portraitSamples: PortraitSample[] | null = null;
  private portraitDetailPoints: THREE.Points | null = null;
  private portraitDetailGeo: THREE.BufferGeometry | null = null;
  private portraitDetailMat: THREE.ShaderMaterial | null = null;

  private textureLoader = new THREE.TextureLoader();
  private ornamentSprites = new Map<
    string,
    { group: THREE.Group; points: THREE.Points | null; basePos: THREE.Vector3; phase: number; targetScale: number }
  >();

  constructor(container: HTMLElement, opts: MiracleEngineOptions = {}) {
    this.container = container;
    this.opts = opts;
    this.palette = opts.palette || 'classic';
    this.currentStage = opts.initialStage || 'talisman';

    this.initWebGL();
  }

  private initWebGL(): void {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(300, Math.round(rect.width || 390));
    const height = Math.max(400, Math.round(rect.height || 844));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      this.webglAvailable = false;
      this.mountFallback2D();
      return;
    }

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.domElement.className = 'miracle3d-canvas';
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040715);
    this.scene.fog = new THREE.FogExp2(0x040818, 0.011);

    const aspect = width / height;
    this.camZ = aspect < 0.72 ? 11.4 : 8.5;
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 80);
    this.camera.position.set(0, 0.25, this.camZ);
    this.camera.lookAt(0, 0.12, 0);

    // Calibrated luxury UnrealBloomPass: rich emerald body stays crisp, golden garlands & crown star glow!
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.58, 0.45, 0.58);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.worldGroup = new THREE.Group();
    this.worldGroup.position.y = aspect < 0.72 ? 0.66 : 0.10;
    this.scene.add(this.worldGroup);

    this.buildAlpineBackdrop(aspect);
    this.buildBackgroundCosmos();
    this.buildVolumetricAuras();
    this.buildAllFormations(null);
    this.buildParticleClouds(dpr);

    this.ornamentGroup = new THREE.Group();
    this.ornamentGroup.visible = this.currentStage === 'tree';
    this.worldGroup.add(this.ornamentGroup);

    this.buildConstellationOverlay();
    this.loadConstellationPortrait();

    if (this.opts.talismanUrl) {
      this.sampleTalismanImage(this.opts.talismanUrl);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.startLoop();
  }

  private buildAlpineBackdrop(aspect: number): void {
    if (!this.scene) return;
    // Far moonlit snowy Alps plane dimmed safely below bloom threshold (0x4c5d80 ~ 0.34 lum)
    // so every galaxy/constellation/tree particle sits grounded over the cabin's Alpine night peaks!
    const nightTex = this.textureLoader.load(ASSETS.world.alpsNight);
    nightTex.colorSpace = THREE.SRGBColorSpace;
    const h = 25;
    const w = Math.max(25, h * Math.max(aspect, 1));
    const nightMat = new THREE.MeshBasicMaterial({
      map: nightTex,
      color: 0x4c5d80,
      fog: false,
      depthWrite: false,
    });
    this.nightBackdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), nightMat);
    this.nightBackdropMesh.position.set(0, -0.4, -18);
    this.nightBackdropMesh.renderOrder = -10;
    this.scene.add(this.nightBackdropMesh);

    // Expanding spring Alpine valley portal revealed from Gift Box -> continuous into Act 6!
    const bloomTex = this.textureLoader.load(ASSETS.world.alpsBloom);
    bloomTex.colorSpace = THREE.SRGBColorSpace;
    this.valleyPortalMat = new THREE.MeshBasicMaterial({
      map: bloomTex,
      color: 0xdbe6f4,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.valleyPortalMesh = new THREE.Mesh(new THREE.CircleGeometry(7.2, 48), this.valleyPortalMat);
    this.valleyPortalMesh.position.set(0, 0.35, -3.2);
    this.valleyPortalMesh.scale.set(0.16, 0.16, 1);
    this.valleyPortalMesh.visible = false;
    this.valleyPortalMesh.renderOrder = -4;
    this.scene.add(this.valleyPortalMesh);
  }

  private createRadialGlowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.28, 'rgba(255, 255, 255, 0.46)');
    g.addColorStop(0.62, 'rgba(255, 255, 255, 0.12)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  private buildVolumetricAuras(): void {
    if (!this.worldGroup) return;
    const pal = PALETTE_CONFIG[this.palette];
    this.glowTex = this.createRadialGlowTexture();

    // 1. Soft atmospheric inner aura behind the 3D Particle Christmas Tree (zero flat cone edges!)
    this.treeAuraGroup = new THREE.Group();
    this.treeHeartAuraMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: pal.auraHex,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const heartAura = new THREE.Sprite(this.treeHeartAuraMat);
    heartAura.position.set(0, -0.35, -0.2);
    heartAura.scale.set(5.4, 6.4, 1);
    this.treeAuraGroup.add(heartAura);

    this.treeStarAuraMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: pal.starHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const starAura = new THREE.Sprite(this.treeStarAuraMat);
    starAura.position.set(0, 2.86, 0.05);
    starAura.scale.set(2.2, 2.2, 1);
    this.treeAuraGroup.add(starAura);

    this.treeAuraGroup.visible = this.currentStage === 'tree';
    this.worldGroup.add(this.treeAuraGroup);

    // 2. Soft golden galactic core glow for Milky Way
    this.galaxyAuraSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffba52,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.galaxyAuraSprite.position.set(0, 0.12, -0.1);
    this.galaxyAuraSprite.scale.set(4.6, 3.4, 1);
    this.galaxyAuraSprite.visible = this.currentStage === 'galaxy';
    this.worldGroup.add(this.galaxyAuraSprite);

    // 3. Soft ruby-gold inner glow for the 3D Particle Gift Box
    this.giftAuraSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0x991834,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.giftAuraSprite.position.set(0, -0.05, -0.1);
    this.giftAuraSprite.scale.set(4.6, 4.6, 1);
    this.giftAuraSprite.visible = this.currentStage === 'gift';
    this.worldGroup.add(this.giftAuraSprite);
  }

  private buildBackgroundCosmos(): void {
    if (!this.scene) return;
    const pos = new Float32Array(BG_STAR_COUNT * 3);
    const col = new Float32Array(BG_STAR_COUNT * 3);
    for (let i = 0; i < BG_STAR_COUNT; i++) {
      const r = 15 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 7;

      const tint = Math.random();
      if (tint < 0.4) {
        col[i * 3] = 0.52; col[i * 3 + 1] = 0.72; col[i * 3 + 2] = 1.0;
      } else if (tint < 0.75) {
        col[i * 3] = 0.96; col[i * 3 + 1] = 0.88; col[i * 3 + 2] = 0.66;
      } else {
        col[i * 3] = 0.78; col[i * 3 + 1] = 0.64; col[i * 3 + 2] = 0.98;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.065,
      vertexColors: true,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bgPoints = new THREE.Points(geo, mat);
    this.scene.add(this.bgPoints);
  }

  private buildAllFormations(
    talismanSample: Array<{ x: number; y: number; r: number; g: number; b: number; isInk: boolean }> | null
  ): void {
    const pal = PALETTE_CONFIG[this.palette];

    const mkBody = (): BodyBuf => ({
      pos: new Float32Array(BODY_COUNT * 3),
      col: new Float32Array(BODY_COUNT * 3),
      size: new Float32Array(BODY_COUNT),
      alpha: new Float32Array(BODY_COUNT),
    });

    const mkSparkle = (): SparkleBuf => ({
      pos: new Float32Array(SPARKLE_COUNT * 3),
      col: new Float32Array(SPARKLE_COUNT * 3),
      size: new Float32Array(SPARKLE_COUNT),
      role: new Float32Array(SPARKLE_COUNT),
    });

    const bTalisman = mkBody();
    const bGalaxy = mkBody();
    const bConstellation = mkBody();
    const bTree = mkBody();
    const bGift = mkBody();
    const bSupernova = mkBody();

    const sTalisman = mkSparkle();
    const sGalaxy = mkSparkle();
    const sConstellation = mkSparkle();
    const sTree = mkSparkle();
    const sGift = mkSparkle();
    const sSupernova = mkSparkle();

    // =========================================================================
    // PASS A: 9,200 RICH SATURATED VOLUMETRIC BODY PARTICLES (NormalBlending)
    // =========================================================================
    for (let i = 0; i < BODY_COUNT; i++) {
      const i3 = i * 3;

      // ---- 1A. Talisman Body ----
      if (talismanSample && talismanSample.length > 40) {
        const sp = talismanSample[i % talismanSample.length];
        bTalisman.pos[i3] = sp.x + (Math.random() - 0.5) * 0.03;
        bTalisman.pos[i3 + 1] = sp.y + (Math.random() - 0.5) * 0.03;
        bTalisman.pos[i3 + 2] = (sp.isInk ? 0.10 : 0.0) + (Math.random() - 0.5) * 0.05;
        bTalisman.col[i3] = sp.r; bTalisman.col[i3 + 1] = sp.g; bTalisman.col[i3 + 2] = sp.b;
        bTalisman.size[i] = sp.isInk ? 6.4 : 5.2;
        bTalisman.alpha[i] = sp.isInk ? 0.90 : 0.62;
      } else {
        bTalisman.pos[i3] = (Math.random() - 0.5) * 2.35;
        bTalisman.pos[i3 + 1] = (Math.random() - 0.5) * 3.85;
        bTalisman.pos[i3 + 2] = (Math.random() - 0.5) * 0.08;
        bTalisman.col[i3] = 0.88; bTalisman.col[i3 + 1] = 0.66; bTalisman.col[i3 + 2] = 0.22;
        bTalisman.size[i] = 5.2 + Math.random() * 2.2;
        bTalisman.alpha[i] = 0.64;
      }

      // ---- 2A. Milky Way Galaxy Nebula Arms (Rich Electric Sapphire + Amethyst Violet!) ----
      {
        const arm = i % 4;
        const rad = 0.24 + Math.pow(Math.random(), 0.78) * 3.95;
        const spin = rad * 1.72 + arm * Math.PI * 0.5;
        const spread = (0.14 + rad * 0.16) * (Math.random() - 0.5) * 2.2;
        const gx = Math.cos(spin) * rad + spread;
        const gz = Math.sin(spin) * rad + (Math.random() - 0.5) * (0.28 + rad * 0.22);
        const gy = (Math.random() - 0.5) * (0.58 * Math.exp(-rad * 0.52) + 0.16);

        const tiltX = 0.66;
        const tiltZ = -0.32;
        const ry = gy * Math.cos(tiltX) - gz * Math.sin(tiltX);
        const rz = gy * Math.sin(tiltX) + gz * Math.cos(tiltX);
        const rx = gx * Math.cos(tiltZ) - ry * Math.sin(tiltZ);
        const ry2 = gx * Math.sin(tiltZ) + ry * Math.cos(tiltZ);

        bGalaxy.pos[i3] = rx;
        bGalaxy.pos[i3 + 1] = ry2 + 0.12;
        bGalaxy.pos[i3 + 2] = rz;

        const coreMix = Math.exp(-rad * 0.88);
        if (arm % 2 === 0) {
          bGalaxy.col[i3] = 0.16 + coreMix * 0.82;
          bGalaxy.col[i3 + 1] = 0.56 + coreMix * 0.34;
          bGalaxy.col[i3 + 2] = 1.0 - coreMix * 0.32;
        } else {
          bGalaxy.col[i3] = 0.76 + coreMix * 0.24;
          bGalaxy.col[i3 + 1] = 0.32 + coreMix * 0.54;
          bGalaxy.col[i3 + 2] = 0.98 - coreMix * 0.38;
        }
        bGalaxy.size[i] = 5.4 + Math.random() * 5.2 + coreMix * 3.0;
        bGalaxy.alpha[i] = 0.46 + coreMix * 0.34;
      }

      // ---- 3A. Daxian Constellation Deep Indigo Celestial Halo & Soft Portrait Dust ----
      {
        if (i < 3400) {
          const edge = DAXIAN_CONSTELLATION_EDGES[i % DAXIAN_CONSTELLATION_EDGES.length];
          const pA = DAXIAN_CONSTELLATION_PTS[edge[0]];
          const pB = DAXIAN_CONSTELLATION_PTS[edge[1]];
          const t = Math.random();
          bConstellation.pos[i3] = pA[0] + (pB[0] - pA[0]) * t + (Math.random() - 0.5) * 0.08;
          bConstellation.pos[i3 + 1] = pA[1] + (pB[1] - pA[1]) * t + (Math.random() - 0.5) * 0.08;
          bConstellation.pos[i3 + 2] = pA[2] + (pB[2] - pA[2]) * t - 0.05;
          bConstellation.col[i3] = 0.36; bConstellation.col[i3 + 1] = 0.66; bConstellation.col[i3 + 2] = 1.0;
          bConstellation.size[i] = 4.6 + Math.random() * 2.2;
          bConstellation.alpha[i] = 0.42;
        } else if (i < 6000) {
          // Outer zodiac celestial ring framing Daxian
          const ang = ((i - 3400) / 2600) * Math.PI * 2;
          const ringR = 2.48 + (Math.random() - 0.5) * 0.16;
          bConstellation.pos[i3] = Math.cos(ang) * ringR;
          bConstellation.pos[i3 + 1] = Math.sin(ang) * ringR + 0.68;
          bConstellation.pos[i3 + 2] = -0.65;
          bConstellation.col[i3] = 0.24; bConstellation.col[i3 + 1] = 0.46; bConstellation.col[i3 + 2] = 0.88;
          bConstellation.size[i] = 4.8 + Math.random() * 2.4;
          bConstellation.alpha[i] = 0.38;
        } else {
          // Distant starry cosmos wisps behind Daxian
          const ang = Math.random() * Math.PI * 2;
          const r = 2.4 + Math.random() * 3.4;
          bConstellation.pos[i3] = Math.cos(ang) * r;
          bConstellation.pos[i3 + 1] = (Math.random() - 0.5) * 6.5 + 0.4;
          bConstellation.pos[i3 + 2] = -1.8 - Math.random() * 2.2;
          bConstellation.col[i3] = 0.22; bConstellation.col[i3 + 1] = 0.38; bConstellation.col[i3 + 2] = 0.78;
          bConstellation.size[i] = 4.0 + Math.random() * 3.0;
          bConstellation.alpha[i] = 0.26;
        }
      }

      // ---- 4A. CROWN JEWEL: 9,200 LUSH SCULPTED EMERALD-JADE PINE BOUGH PARTICLES! ----
      {
        if (i < 8600) {
          // 12 sculpted evergreen pine tiers with 7-lobe drooping scalloped boughs + frosted snow tips!
          const t = i / 8600;
          const tierCount = 12;
          const tierIdx = Math.floor(t * tierCount);
          const tierLocal = t * tierCount - tierIdx;
          const yNorm = (tierIdx + tierLocal * 0.84) / tierCount;
          const y = -2.38 + yNorm * 5.04;
          const maxR = (1.0 - Math.pow(yNorm, 0.88)) * 2.52 + 0.08;
          const angle = Math.random() * Math.PI * 2;
          const lobe = 0.82 + 0.22 * Math.sin(angle * 7.0 + tierIdx * 1.15);
          // Volumetric fill denser toward exterior boughs so silhouette looks lush, organic & feathery!
          const radialFill = Math.pow(Math.random(), 0.42);
          const r = maxR * lobe * radialFill;
          const tipDroop = radialFill * radialFill * (1 - yNorm) * 0.28;

          bTree.pos[i3] = Math.cos(angle) * r;
          bTree.pos[i3 + 1] = y - tipDroop + (Math.random() - 0.5) * 0.08;
          bTree.pos[i3 + 2] = Math.sin(angle) * r;

          const edgeMix = Math.min(1, Math.pow(radialFill, 1.3));
          if (radialFill > 0.93 && Math.random() < 0.35) {
            // Delicate icy snow dusting on outer pine tips
            bTree.col[i3] = pal.frost[0];
            bTree.col[i3 + 1] = pal.frost[1];
            bTree.col[i3 + 2] = pal.frost[2];
            bTree.size[i] = 6.4;
            bTree.alpha[i] = 0.78;
          } else {
            bTree.col[i3] = pal.foliageA[0] + (pal.foliageB[0] - pal.foliageA[0]) * edgeMix;
            bTree.col[i3 + 1] = pal.foliageA[1] + (pal.foliageB[1] - pal.foliageA[1]) * edgeMix;
            bTree.col[i3 + 2] = pal.foliageA[2] + (pal.foliageB[2] - pal.foliageA[2]) * edgeMix;
            bTree.size[i] = 5.4 + edgeMix * 4.2;
            bTree.alpha[i] = 0.58 + edgeMix * 0.30;
          }
        } else {
          // Warm dark cedar pine trunk beneath bottom skirt
          const j = i - 8600;
          const ang = Math.random() * Math.PI * 2;
          const yNorm = j / 600;
          const r = (0.18 + (1 - yNorm) * 0.035) * Math.sqrt(Math.random());
          bTree.pos[i3] = Math.cos(ang) * r;
          bTree.pos[i3 + 1] = -2.62 + yNorm * 0.46;
          bTree.pos[i3 + 2] = Math.sin(ang) * r;
          bTree.col[i3] = 0.18; bTree.col[i3 + 1] = 0.18; bTree.col[i3 + 2] = 0.11;
          bTree.size[i] = 3.2;
          bTree.alpha[i] = 0.32;
        }
      }

      // ---- 5A. LUXURY RUBY-VELVET PARTICLE GIFT BOX BODY (ZERO SOLID PLASTIC CUBE!) ----
      {
        const half = 1.18;
        const face = i % 6;
        const a = (Math.random() - 0.5) * 2 * half;
        const b = (Math.random() - 0.5) * 2 * half;
        let x = 0;
        let y = 0;
        let z = 0;
        if (face === 0) { x = a; y = b; z = half; }
        else if (face === 1) { x = a; y = b; z = -half; }
        else if (face === 2) { x = half; y = a; z = b; }
        else if (face === 3) { x = -half; y = a; z = b; }
        else if (face === 4) { x = a; y = half; z = b; }
        else { x = a; y = -half; z = b; }

        bGift.pos[i3] = x + (Math.random() - 0.5) * 0.04;
        bGift.pos[i3 + 1] = y - 0.14 + (Math.random() - 0.5) * 0.04;
        bGift.pos[i3 + 2] = z + (Math.random() - 0.5) * 0.04;

        // Rich velvety crimson gradient across faces
        const centerDist = Math.hypot(a, b) / (half * 1.414);
        bGift.col[i3] = 0.72 + (1 - centerDist) * 0.24;
        bGift.col[i3 + 1] = 0.08 + (1 - centerDist) * 0.12;
        bGift.col[i3 + 2] = 0.18 + (1 - centerDist) * 0.10;
        bGift.size[i] = 6.8 + Math.random() * 2.8;
        bGift.alpha[i] = 0.74;
      }

      // ---- 6A. Supernova Nebula Plumes ----
      {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const rad = 1.4 + Math.pow(Math.random(), 0.6) * 4.4;
        bSupernova.pos[i3] = rad * Math.sin(phi) * Math.cos(theta);
        bSupernova.pos[i3 + 1] = rad * Math.cos(phi) * 1.12;
        bSupernova.pos[i3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
        const pick = i % 3;
        if (pick === 0) { bSupernova.col[i3] = 1.0; bSupernova.col[i3 + 1] = 0.76; bSupernova.col[i3 + 2] = 0.28; }
        else if (pick === 1) { bSupernova.col[i3] = 0.34; bSupernova.col[i3 + 1] = 0.78; bSupernova.col[i3 + 2] = 1.0; }
        else { bSupernova.col[i3] = 0.96; bSupernova.col[i3 + 1] = 0.48; bSupernova.col[i3 + 2] = 0.78; }
        bSupernova.size[i] = 6.2 + Math.random() * 4.0;
        bSupernova.alpha[i] = 0.68;
      }
    }

    // =========================================================================
    // PASS B: 4,400 BLAZING HDR ADDITIVE GARLANDS, CROWN STAR & JEWEL SPARKLES
    // =========================================================================
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const i3 = i * 3;

      // ---- 1B. Talisman Cinnabar Ink & Golden Frame Sparkles ----
      if (talismanSample && talismanSample.length > 40) {
        const inkOnly = talismanSample.filter((s) => s.isInk);
        const pool = inkOnly.length > 20 ? inkOnly : talismanSample;
        const sp = pool[i % pool.length];
        sTalisman.pos[i3] = sp.x + (Math.random() - 0.5) * 0.04;
        sTalisman.pos[i3 + 1] = sp.y + (Math.random() - 0.5) * 0.04;
        sTalisman.pos[i3 + 2] = 0.14 + (Math.random() - 0.5) * 0.06;
        sTalisman.col[i3] = 1.0; sTalisman.col[i3 + 1] = 0.28; sTalisman.col[i3 + 2] = 0.18;
        sTalisman.size[i] = 6.2 + Math.random() * 2.5;
        sTalisman.role[i] = i % 8 === 0 ? 0.92 : 0.60;
      } else if (i < 1600) {
        const perim = (i / 1600) * 4;
        let x = 0; let y = 0;
        if (perim < 1) { x = -1.2 + perim * 2.4; y = 1.95; }
        else if (perim < 2) { x = 1.2; y = 1.95 - (perim - 1) * 3.9; }
        else if (perim < 3) { x = 1.2 - (perim - 2) * 2.4; y = -1.95; }
        else { x = -1.2; y = -1.95 + (perim - 3) * 3.9; }
        sTalisman.pos[i3] = x; sTalisman.pos[i3 + 1] = y; sTalisman.pos[i3 + 2] = 0.06;
        sTalisman.col[i3] = 1.0; sTalisman.col[i3 + 1] = 0.82; sTalisman.col[i3 + 2] = 0.30;
        sTalisman.size[i] = 6.4;
        sTalisman.role[i] = 0.62;
      } else {
        const st = (i - 1600) / (SPARKLE_COUNT - 1600);
        sTalisman.pos[i3] = Math.sin(st * Math.PI * 5.0) * 0.58 * (1 - st * 0.22) + (Math.random() - 0.5) * 0.05;
        sTalisman.pos[i3 + 1] = 1.52 - st * 3.04;
        sTalisman.pos[i3 + 2] = 0.14;
        sTalisman.col[i3] = 1.0; sTalisman.col[i3 + 1] = 0.24; sTalisman.col[i3 + 2] = 0.16;
        sTalisman.size[i] = 7.4;
        sTalisman.role[i] = i % 10 === 0 ? 0.92 : 0.68;
      }

      // ---- 2B. Galaxy Golden Core & Glittering Spiral Diamond Stars ----
      {
        const isCore = i < 720;
        const arm = i % 4;
        const rad = isCore
          ? Math.pow(Math.random(), 0.85) * 0.82
          : 0.38 + Math.pow(Math.random(), 0.78) * 3.85;
        const spin = rad * 1.72 + arm * Math.PI * 0.5;
        const spread = (0.08 + rad * 0.12) * (Math.random() - 0.5) * 1.9;
        const gx = Math.cos(spin) * rad + spread;
        const gz = Math.sin(spin) * rad + (Math.random() - 0.5) * (0.20 + rad * 0.16);
        const gy = (Math.random() - 0.5) * (0.48 * Math.exp(-rad * 0.65) + 0.12);

        const tiltX = 0.66;
        const tiltZ = -0.32;
        const ry = gy * Math.cos(tiltX) - gz * Math.sin(tiltX);
        const rz = gy * Math.sin(tiltX) + gz * Math.cos(tiltX);
        const rx = gx * Math.cos(tiltZ) - ry * Math.sin(tiltZ);
        const ry2 = gx * Math.sin(tiltZ) + ry * Math.cos(tiltZ);

        sGalaxy.pos[i3] = rx;
        sGalaxy.pos[i3 + 1] = ry2 + 0.12;
        sGalaxy.pos[i3 + 2] = rz;

        if (isCore) {
          sGalaxy.col[i3] = 1.0; sGalaxy.col[i3 + 1] = 0.84; sGalaxy.col[i3 + 2] = 0.42;
          sGalaxy.size[i] = i % 6 === 0 ? 11.5 : 5.4;
          sGalaxy.role[i] = i % 6 === 0 ? 0.94 : 0.48;
        } else if (i % 9 === 0) {
          // Brilliant 4-point diamond foreground star in spiral arms
          sGalaxy.col[i3] = arm % 2 === 0 ? 0.68 : 1.0;
          sGalaxy.col[i3 + 1] = arm % 2 === 0 ? 0.90 : 0.86;
          sGalaxy.col[i3 + 2] = arm % 2 === 0 ? 1.0 : 0.64;
          sGalaxy.size[i] = 11.2 + Math.random() * 4.5;
          sGalaxy.role[i] = 0.96;
        } else {
          sGalaxy.col[i3] = arm % 2 === 0 ? 0.38 : 0.92;
          sGalaxy.col[i3 + 1] = arm % 2 === 0 ? 0.78 : 0.54;
          sGalaxy.col[i3 + 2] = 1.0;
          sGalaxy.size[i] = 4.6 + Math.random() * 2.8;
          sGalaxy.role[i] = 0.45;
        }
      }

      // ---- 3B. Daxian Rounded-Square Glasses Rabbit Constellation Sparkles ----
      {
        if (i < 1600) {
          // Luminous twin ROUNDED-SQUARE golden glasses rims (matching Daxian's tortoiseshell frames)
          const isLeft = i < 800;
          const a = ((i % 800) / 800) * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const rx = 0.37 + (Math.random() - 0.5) * 0.022;
          const ry = 0.29 + (Math.random() - 0.5) * 0.022;
          const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.62) * rx;
          const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.62) * ry;
          const cx = isLeft ? -0.51 : 0.51;
          sConstellation.pos[i3] = cx + sx;
          sConstellation.pos[i3 + 1] = 0.44 + sy;
          sConstellation.pos[i3 + 2] = 0.22;
          sConstellation.col[i3] = 1.0; sConstellation.col[i3 + 1] = 0.84; sConstellation.col[i3 + 2] = 0.34;
          sConstellation.size[i] = i % 16 === 0 ? 6.2 : 3.2;
          sConstellation.role[i] = i % 16 === 0 ? 0.72 : 0.38;
        } else if (i < 2350) {
          // Blazing anchor stars with crisp magnitude hierarchy
          const nodeIdx = i % DAXIAN_CONSTELLATION_PTS.length;
          const node = DAXIAN_CONSTELLATION_PTS[nodeIdx];
          const isHero = HERO_CONSTELLATION_STARS.has(nodeIdx);
          const r = Math.pow(Math.random(), 2.4) * (isHero ? 0.08 : 0.045);
          const a = Math.random() * Math.PI * 2;
          sConstellation.pos[i3] = node[0] + Math.cos(a) * r;
          sConstellation.pos[i3 + 1] = node[1] + Math.sin(a) * r;
          sConstellation.pos[i3 + 2] = node[2] + 0.05;
          sConstellation.col[i3] = 1.0;
          sConstellation.col[i3 + 1] = isHero ? 0.94 : 0.84;
          sConstellation.col[i3 + 2] = isHero ? 0.62 : 0.98;
          sConstellation.size[i] = isHero ? (i % 2 === 0 ? 13.8 : 7.8) : 6.4;
          sConstellation.role[i] = isHero && i % 2 === 0 ? 0.98 : 0.64;
        } else if (i < 3700) {
          const edge = DAXIAN_CONSTELLATION_EDGES[i % DAXIAN_CONSTELLATION_EDGES.length];
          const pA = DAXIAN_CONSTELLATION_PTS[edge[0]];
          const pB = DAXIAN_CONSTELLATION_PTS[edge[1]];
          const t = Math.random();
          sConstellation.pos[i3] = pA[0] + (pB[0] - pA[0]) * t + (Math.random() - 0.5) * 0.025;
          sConstellation.pos[i3 + 1] = pA[1] + (pB[1] - pA[1]) * t + (Math.random() - 0.5) * 0.025;
          sConstellation.pos[i3 + 2] = pA[2] + (pB[2] - pA[2]) * t;
          sConstellation.col[i3] = 0.72; sConstellation.col[i3 + 1] = 0.90; sConstellation.col[i3 + 2] = 1.0;
          sConstellation.size[i] = 3.8 + Math.random() * 1.8;
          sConstellation.role[i] = 0.42;
        } else {
          const ang = ((i - 3700) / (SPARKLE_COUNT - 3700)) * Math.PI * 2;
          sConstellation.pos[i3] = Math.cos(ang) * 2.54;
          sConstellation.pos[i3 + 1] = Math.sin(ang) * 2.54 + 0.72;
          sConstellation.pos[i3 + 2] = -0.62;
          sConstellation.col[i3] = 0.56; sConstellation.col[i3 + 1] = 0.78; sConstellation.col[i3 + 2] = 1.0;
          sConstellation.size[i] = i % 14 === 0 ? 9.5 : 4.2;
          sConstellation.role[i] = i % 14 === 0 ? 0.92 : 0.40;
        }
      }

      // ---- 4B. CHRISTMAS TREE BLAZING GARLANDS + JEWEL BAUBLES + RADIANT CROWN STAR + MAGIC RINGS ----
      {
        if (i < 1850) {
          // Twin Counter-Rotating Liquid-Gold & Rose-Amber Helical Light Garlands!
          const isRibbonA = i < 1080;
          const frac = isRibbonA ? i / 1080 : (i - 1080) / 770;
          const turns = isRibbonA ? 5.6 : -4.2;
          const ang = frac * Math.PI * 2 * turns + (isRibbonA ? 0 : Math.PI);
          const y = -2.30 + frac * 4.88;
          const r = (1.0 - Math.pow(frac, 0.88)) * 2.60 + 0.14;
          const spread = (Math.random() - 0.5) * 0.08;

          sTree.pos[i3] = Math.cos(ang) * (r + spread);
          sTree.pos[i3 + 1] = y + (Math.random() - 0.5) * 0.06;
          sTree.pos[i3 + 2] = Math.sin(ang) * (r + spread);

          const rc = isRibbonA ? pal.ribbonA : pal.ribbonB;
          sTree.col[i3] = rc[0]; sTree.col[i3 + 1] = rc[1]; sTree.col[i3 + 2] = rc[2];
          sTree.size[i] = isRibbonA ? 7.6 : 6.6;
          sTree.role[i] = 0.64;
        } else if (i < 2450) {
          // 600 Sparkling Jewel Fairy Bauble Orbs with 4-point optical cinema star flares!
          const frac = Math.pow(Math.random(), 0.76);
          const y = -2.20 + frac * 4.62;
          const ang = Math.random() * Math.PI * 2;
          const r = (1.0 - Math.pow(frac, 0.88)) * 2.52 + 0.15;
          sTree.pos[i3] = Math.cos(ang) * r;
          sTree.pos[i3 + 1] = y;
          sTree.pos[i3 + 2] = Math.sin(ang) * r;

          const pick = i % 4;
          if (pick === 0) {
            sTree.col[i3] = pal.accentA[0]; sTree.col[i3 + 1] = pal.accentA[1]; sTree.col[i3 + 2] = pal.accentA[2];
          } else if (pick === 1) {
            sTree.col[i3] = 1.0; sTree.col[i3 + 1] = 0.88; sTree.col[i3 + 2] = 0.34;
          } else if (pick === 2) {
            sTree.col[i3] = pal.accentB[0]; sTree.col[i3 + 1] = pal.accentB[1]; sTree.col[i3 + 2] = pal.accentB[2];
          } else {
            sTree.col[i3] = 1.0; sTree.col[i3 + 1] = 0.96; sTree.col[i3 + 2] = 0.88;
          }
          sTree.size[i] = 11.2 + Math.random() * 5.2;
          sTree.role[i] = 0.96;
        } else if (i < 3180) {
          // Sculpted Radiant 5-Point Golden Crown Star at Tree Apex (pure sparkling starlight, ZERO flat wireframe!)
          const j = i - 2450;
          const rayIdx = j % 10;
          const isOuter = rayIdx % 2 === 0;
          const baseAng = (rayIdx / 10) * Math.PI * 2 + Math.PI * 0.5;
          const nextAng = ((rayIdx + 1) / 10) * Math.PI * 2 + Math.PI * 0.5;
          const rA = isOuter ? 0.58 : 0.22;
          const rB = isOuter ? 0.22 : 0.58;
          const edgeT = Math.random();
          // Extra concentration on sculpted star edges & gleaming center core
          const fill = j % 3 === 0 ? 0.96 : 0.15 + Math.pow(Math.random(), 0.7) * 0.85;
          const sx = (Math.cos(baseAng) * rA * (1 - edgeT) + Math.cos(nextAng) * rB * edgeT) * fill;
          const sy = (Math.sin(baseAng) * rA * (1 - edgeT) + Math.sin(nextAng) * rB * edgeT) * fill;
          const sz = (1 - fill) * (Math.random() - 0.5) * 0.24;

          sTree.pos[i3] = sx;
          sTree.pos[i3 + 1] = 2.86 + sy;
          sTree.pos[i3 + 2] = sz;
          sTree.col[i3] = 1.0; sTree.col[i3 + 1] = 0.90; sTree.col[i3 + 2] = 0.42;
          sTree.size[i] = j % 5 === 0 ? 12.6 : 6.4;
          sTree.role[i] = j % 5 === 0 ? 0.98 : 0.68;
        } else if (i < 3960) {
          // A loose scattering of reflected snow and warm light settles around the trunk.
          const ang = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * 2.25;
          sTree.pos[i3] = Math.cos(ang) * r;
          sTree.pos[i3 + 1] = -2.65 + (Math.random() - 0.5) * 0.18;
          sTree.pos[i3 + 2] = Math.sin(ang) * r;
          const warm = Math.random() < 0.28;
          sTree.col[i3] = warm ? 0.94 : 0.66;
          sTree.col[i3 + 1] = warm ? 0.78 : 0.82;
          sTree.col[i3 + 2] = warm ? 0.46 : 1.0;
          sTree.size[i] = warm ? 4.6 : 3.4;
          sTree.role[i] = warm ? 0.38 : 0.24;
        } else {
          // Gently Orbiting Winter Snowflakes & Rising Warm Candlelight Embers around Tree!
          const ang = Math.random() * Math.PI * 2;
          const r = 2.65 + Math.random() * 2.35;
          sTree.pos[i3] = Math.cos(ang) * r;
          sTree.pos[i3 + 1] = -2.6 + Math.random() * 6.0;
          sTree.pos[i3 + 2] = Math.sin(ang) * r;
          const isEmber = i % 2 === 0;
          sTree.col[i3] = isEmber ? 1.0 : 0.82;
          sTree.col[i3 + 1] = isEmber ? 0.80 : 0.94;
          sTree.col[i3 + 2] = isEmber ? 0.38 : 1.0;
          sTree.size[i] = isEmber ? 7.8 : 5.4;
          sTree.role[i] = i % 5 === 0 ? 0.92 : 0.42;
        }
      }

      // ---- 5B. GIFT BOX BLAZING GOLDEN CROSS-RIBBONS, BEVELED EDGES & 4-LOOP STARLIGHT BOW ----
      {
        const half = 1.20;
        if (i < 2100) {
          // Blazing champagne-gold cross-ribbons & luminous architectural edges wrapping the ruby box!
          const face = i % 6;
          const along = (Math.random() - 0.5) * 2 * half;
          const strip = (Math.random() - 0.5) * 0.34;
          const cross = i % 12 < 6;
          let x = 0; let y = 0; let z = 0;
          if (face === 0) { x = cross ? strip : along; y = cross ? along : strip; z = half; }
          else if (face === 1) { x = cross ? strip : along; y = cross ? along : strip; z = -half; }
          else if (face === 2) { x = half; y = cross ? along : strip; z = cross ? strip : along; }
          else if (face === 3) { x = -half; y = cross ? along : strip; z = cross ? strip : along; }
          else if (face === 4) { x = cross ? strip : along; y = half; z = cross ? along : strip; }
          else { x = cross ? strip : along; y = -half; z = cross ? along : strip; }

          sGift.pos[i3] = x * 1.02;
          sGift.pos[i3 + 1] = y * 1.02 - 0.14;
          sGift.pos[i3 + 2] = z * 1.02;
          sGift.col[i3] = 1.0; sGift.col[i3 + 1] = 0.84; sGift.col[i3 + 2] = 0.34;
          sGift.size[i] = i % 14 === 0 ? 10.5 : 6.6;
          sGift.role[i] = i % 14 === 0 ? 0.94 : 0.64;
        } else if (i < 3600) {
          // Sculptural 4-Loop Golden Ribbon Bow atop the Gift Lid!
          const j = i - 2100;
          const loop = j % 4;
          const t = Math.random() * Math.PI * 2;
          const bowR = 0.72 * Math.sin(t * 0.5);
          const ang = loop * Math.PI * 0.5 + 0.42;
          const bx = Math.cos(ang) * Math.abs(bowR) * 1.24;
          const bz = Math.sin(ang) * Math.abs(bowR) * 1.24;
          const by = half - 0.08 + Math.sin(t) * 0.38 + 0.28;
          sGift.pos[i3] = bx + (Math.random() - 0.5) * 0.06;
          sGift.pos[i3 + 1] = by + (Math.random() - 0.5) * 0.05;
          sGift.pos[i3 + 2] = bz + (Math.random() - 0.5) * 0.06;
          sGift.col[i3] = 1.0; sGift.col[i3 + 1] = 0.90; sGift.col[i3 + 2] = 0.44;
          sGift.size[i] = j % 7 === 0 ? 11.4 : 6.4;
          sGift.role[i] = j % 7 === 0 ? 0.96 : 0.68;
        } else {
          // Orbiting golden anticipation stardust around gift box
          const ang = Math.random() * Math.PI * 2;
          const rad = 1.85 + Math.random() * 1.55;
          sGift.pos[i3] = Math.cos(ang) * rad;
          sGift.pos[i3 + 1] = (Math.random() - 0.5) * 3.3;
          sGift.pos[i3 + 2] = Math.sin(ang) * rad;
          sGift.col[i3] = 1.0; sGift.col[i3 + 1] = 0.86; sGift.col[i3 + 2] = 0.46;
          sGift.size[i] = i % 8 === 0 ? 10.2 : 5.2;
          sGift.role[i] = i % 8 === 0 ? 0.92 : 0.45;
        }
      }

      // ---- 6B. Open-Gift Starlight Supernova ----
      {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const rad = 0.9 + Math.pow(Math.random(), 0.55) * 4.8;
        sSupernova.pos[i3] = rad * Math.sin(phi) * Math.cos(theta);
        sSupernova.pos[i3 + 1] = rad * Math.cos(phi) * 1.15;
        sSupernova.pos[i3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
        const pick = i % 3;
        if (pick === 0) { sSupernova.col[i3] = 1.0; sSupernova.col[i3 + 1] = 0.86; sSupernova.col[i3 + 2] = 0.38; }
        else if (pick === 1) { sSupernova.col[i3] = 0.46; sSupernova.col[i3 + 1] = 0.88; sSupernova.col[i3 + 2] = 1.0; }
        else { sSupernova.col[i3] = 1.0; sSupernova.col[i3 + 1] = 0.60; sSupernova.col[i3 + 2] = 0.84; }
        sSupernova.size[i] = i % 5 === 0 ? 12.8 : 6.0;
        sSupernova.role[i] = i % 5 === 0 ? 0.96 : 0.58;
      }
    }

    this.bodyFormations = {
      talisman: bTalisman,
      galaxy: bGalaxy,
      constellation: bConstellation,
      tree: bTree,
      gift: bGift,
      supernova: bSupernova,
    };

    this.sparkleFormations = {
      talisman: sTalisman,
      galaxy: sGalaxy,
      constellation: sConstellation,
      tree: sTree,
      gift: sGift,
      supernova: sSupernova,
    };
    if (this.portraitSamples) this.applyPortraitFormation(this.portraitSamples);
  }

  /** Sample the transparent art into real 3D points; no image plane is displayed. */
  private loadConstellationPortrait(): void {
    const img = new Image();
    img.onload = () => {
      if (this.destroyed) return;
      try {
        const width = 144;
        const height = 180;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, width, height);
        const pixels = ctx.getImageData(0, 0, width, height).data;
        const samples: PortraitSample[] = [];
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const offset = (y * width + x) * 4;
            if (pixels[offset + 3] < 100) continue;
            samples.push({
              x: (x / width - 0.5) * 3.45,
              y: (0.5 - y / height) * 4.30 + 0.55,
              r: pixels[offset] / 255,
              g: pixels[offset + 1] / 255,
              b: pixels[offset + 2] / 255,
            });
          }
        }
        if (samples.length < 100) return;
        this.portraitSamples = samples;
        this.applyPortraitFormation(samples);
        this.buildPortraitDetails(samples);
        if (this.constellationGroup) this.constellationGroup.visible = false;
        if (this.currentStage === 'constellation') this.transitionTo('constellation', 1.0);
      } catch {
        // Keep the procedural star map if image sampling is unavailable.
      }
    };
    img.src = ASSETS.daxian.constellationPortrait;
  }

  private applyPortraitFormation(samples: PortraitSample[]): void {
    const body = this.bodyFormations?.constellation;
    const sparkle = this.sparkleFormations?.constellation;
    if (!body || !sparkle || samples.length === 0) return;
    for (let i = 0; i < BODY_COUNT; i++) {
      const p = samples[Math.floor((i * samples.length) / BODY_COUNT) % samples.length];
      const k = i * 3;
      const nx = p.x / 1.72;
      const ny = (p.y - 0.55) / 2.15;
      // A shallow curved relief gives the portrait parallax when the player drags.
      const relief = Math.max(0, 1 - nx * nx * 0.65 - ny * ny * 0.45);
      body.pos[k] = p.x + (Math.random() - 0.5) * 0.018;
      body.pos[k + 1] = p.y + (Math.random() - 0.5) * 0.018;
      body.pos[k + 2] = relief * 0.42 + (Math.random() - 0.5) * 0.08;
      body.col[k] = 0.045 + p.r * 0.82;
      body.col[k + 1] = 0.045 + p.g * 0.80;
      body.col[k + 2] = 0.065 + p.b * 0.84;
      body.size[i] = 4.6 + Math.random() * 0.8;
      const hemFade = Math.max(0, Math.min(1, (p.y + 1.60) / 0.45));
      body.alpha[i] = 0.50 * hemFade;
    }
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const k = i * 3;
      if (i < 350) {
        const p = samples[Math.floor(Math.random() * samples.length)];
        sparkle.pos[k] = p.x + (Math.random() - 0.5) * 0.05;
        sparkle.pos[k + 1] = p.y + (Math.random() - 0.5) * 0.05;
        sparkle.pos[k + 2] = 0.36 + Math.random() * 0.16;
        sparkle.col[k] = 0.25 + p.r * 0.48;
        sparkle.col[k + 1] = 0.30 + p.g * 0.48;
        sparkle.col[k + 2] = 0.38 + p.b * 0.48;
        sparkle.size[i] = 2.2 + Math.random() * 1.3;
        sparkle.role[i] = 0.25;
      } else {
        const a = Math.random() * Math.PI * 2;
        const radius = 2.3 + Math.random() * 1.9;
        sparkle.pos[k] = Math.cos(a) * radius;
        sparkle.pos[k + 1] = Math.sin(a) * radius + 0.55;
        sparkle.pos[k + 2] = -0.45 - Math.random() * 0.65;
        sparkle.col[k] = 0.42;
        sparkle.col[k + 1] = 0.68;
        sparkle.col[k + 2] = 0.95;
        sparkle.size[i] = i % 37 === 0 ? 6.0 : 2.0 + Math.random() * 1.5;
        sparkle.role[i] = i % 37 === 0 ? 0.86 : 0.20;
      }
    }
  }

  /** Additional fine particles are shown only for the portrait, leaving the tree budget unchanged. */
  private buildPortraitDetails(samples: PortraitSample[]): void {
    if (!this.worldGroup || !this.bodyMat || this.portraitDetailPoints) return;
    const count = 65000;
    const pos = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const alpha = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const p = samples[Math.floor((i * samples.length) / count)];
      const k = i * 3;
      const nx = p.x / 1.72;
      const ny = (p.y - 0.55) / 2.15;
      const relief = Math.max(0, 1 - nx * nx * 0.65 - ny * ny * 0.45);
      pos[k] = p.x + (Math.random() - 0.5) * 0.02;
      pos[k + 1] = p.y + (Math.random() - 0.5) * 0.02;
      pos[k + 2] = relief * 0.42 + (Math.random() - 0.5) * 0.08;
      color[k] = 0.045 + p.r * 0.82;
      color[k + 1] = 0.045 + p.g * 0.80;
      color[k + 2] = 0.065 + p.b * 0.84;
      size[i] = 4.7 + Math.random() * 0.5;
      phase[i] = Math.random();
      // Let the cropped lower edge dissolve into the sky, not end as a hard line.
      alpha[i] = 0.94 * Math.max(0, Math.min(1, (p.y + 1.60) / 0.45));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aTargetPos', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('aColorA', new THREE.BufferAttribute(color, 3));
    geo.setAttribute('aColorB', new THREE.BufferAttribute(new Float32Array(color), 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    const mat = this.bodyMat.clone();
    // Facial details need much less motion than the loose galaxy particles.
    mat.vertexShader = BODY_VERTEX_SHADER
      .replace('* 0.022;', '* 0.006;')
      .replace('* 0.018;', '* 0.005;')
      .replace('* 0.022;', '* 0.006;');
    mat.fragmentShader = BODY_FRAGMENT_SHADER
      .replace('varying vec3 vColor;', 'uniform float uPortraitOpacity;\n  varying vec3 vColor;')
      .replace('gl_FragColor = vec4(col, alpha);', 'gl_FragColor = vec4(col, alpha * uPortraitOpacity);');
    mat.uniforms.uPortraitOpacity = { value: 0 };
    mat.uniforms.uMorph.value = 1;
    mat.uniforms.uPointerActive.value = 0;
    mat.uniforms.uSupernova.value = 0;
    const points = new THREE.Points(geo, mat);
    points.visible = this.currentStage === 'constellation';
    points.renderOrder = 2;
    this.worldGroup.add(points);
    this.portraitDetailGeo = geo;
    this.portraitDetailMat = mat;
    this.portraitDetailPoints = points;
  }

  private sampleTalismanImage(url: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const cw = 90;
        const ch = 136;
        const off = document.createElement('canvas');
        off.width = cw;
        off.height = ch;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, cw, ch);
        const data = ctx.getImageData(0, 0, cw, ch).data;
        const samples: Array<{ x: number; y: number; r: number; g: number; b: number; isInk: boolean }> = [];
        for (let y = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++) {
            const idx = (y * cw + x) * 4;
            if (data[idx + 3] < 40) continue;
            const r = data[idx] / 255;
            const g = data[idx + 1] / 255;
            const b = data[idx + 2] / 255;
            const isInk = r > 0.50 && g < 0.38 && b < 0.34;
            if (!isInk && (x + y) % 2 !== 0) continue;
            samples.push({
              x: (x / cw - 0.5) * 2.45,
              y: (0.5 - y / ch) * 3.72,
              r: isInk ? 1.0 : Math.min(0.92, r * 0.95),
              g: isInk ? 0.22 : Math.min(0.75, g * 0.85),
              b: isInk ? 0.16 : Math.min(0.42, b * 0.62),
              isInk,
            });
          }
        }
        if (samples.length > 80) {
          this.buildAllFormations(samples);
          if (this.currentStage === 'talisman' && this.bodyFormations && this.sparkleFormations) {
            this.syncCloudImmediate(this.bodyGeo, this.bodyFormations.talisman, 'body');
            this.syncCloudImmediate(this.sparkleGeo, this.sparkleFormations.talisman, 'sparkle');
          }
        }
      } catch {
        // Keep procedural talisman fallback
      }
    };
    img.src = url;
  }

  private syncCloudImmediate(
    geo: THREE.BufferGeometry | null,
    buf: BodyBuf | SparkleBuf,
    kind: 'body' | 'sparkle'
  ): void {
    if (!geo) return;
    (geo.attributes.position as THREE.BufferAttribute).set(buf.pos);
    (geo.attributes.aTargetPos as THREE.BufferAttribute).set(buf.pos);
    (geo.attributes.aColorA as THREE.BufferAttribute).set(buf.col);
    (geo.attributes.aColorB as THREE.BufferAttribute).set(buf.col);
    (geo.attributes.aSize as THREE.BufferAttribute).set(buf.size);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aTargetPos.needsUpdate = true;
    geo.attributes.aColorA.needsUpdate = true;
    geo.attributes.aColorB.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    if (kind === 'body') {
      (geo.attributes.aAlpha as THREE.BufferAttribute).set((buf as BodyBuf).alpha);
      geo.attributes.aAlpha.needsUpdate = true;
    } else {
      (geo.attributes.aRole as THREE.BufferAttribute).set((buf as SparkleBuf).role);
      geo.attributes.aRole.needsUpdate = true;
    }
  }

  private buildParticleClouds(dpr: number): void {
    if (!this.worldGroup || !this.bodyFormations || !this.sparkleFormations) return;

    // Pass A: Body Volumetric Cloud (NormalBlending)
    const initB = this.bodyFormations[this.currentStage];
    const phaseB = new Float32Array(BODY_COUNT);
    for (let i = 0; i < BODY_COUNT; i++) phaseB[i] = Math.random();

    this.bodyGeo = new THREE.BufferGeometry();
    this.bodyGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(initB.pos), 3));
    this.bodyGeo.setAttribute('aTargetPos', new THREE.BufferAttribute(new Float32Array(initB.pos), 3));
    this.bodyGeo.setAttribute('aColorA', new THREE.BufferAttribute(new Float32Array(initB.col), 3));
    this.bodyGeo.setAttribute('aColorB', new THREE.BufferAttribute(new Float32Array(initB.col), 3));
    this.bodyGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(initB.size), 1));
    this.bodyGeo.setAttribute('aPhase', new THREE.BufferAttribute(phaseB, 1));
    this.bodyGeo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(initB.alpha), 1));

    this.bodyMat = new THREE.ShaderMaterial({
      vertexShader: BODY_VERTEX_SHADER,
      fragmentShader: BODY_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 1 },
        uPixelRatio: { value: dpr },
        uSwirlPower: { value: 2.3 },
        uCamZ: { value: this.camZ },
        uPointer3D: { value: this.pointer3D },
        uPointerActive: { value: 0 },
        uSupernova: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    });
    this.bodyPoints = new THREE.Points(this.bodyGeo, this.bodyMat);
    this.bodyPoints.renderOrder = 1;
    this.worldGroup.add(this.bodyPoints);

    // Pass B: HDR Golden Garland & Cinema Star Sparkle Cloud (AdditiveBlending)
    const initS = this.sparkleFormations[this.currentStage];
    const phaseS = new Float32Array(SPARKLE_COUNT);
    for (let i = 0; i < SPARKLE_COUNT; i++) phaseS[i] = Math.random();

    this.sparkleGeo = new THREE.BufferGeometry();
    this.sparkleGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(initS.pos), 3));
    this.sparkleGeo.setAttribute('aTargetPos', new THREE.BufferAttribute(new Float32Array(initS.pos), 3));
    this.sparkleGeo.setAttribute('aColorA', new THREE.BufferAttribute(new Float32Array(initS.col), 3));
    this.sparkleGeo.setAttribute('aColorB', new THREE.BufferAttribute(new Float32Array(initS.col), 3));
    this.sparkleGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(initS.size), 1));
    this.sparkleGeo.setAttribute('aPhase', new THREE.BufferAttribute(phaseS, 1));
    this.sparkleGeo.setAttribute('aRole', new THREE.BufferAttribute(new Float32Array(initS.role), 1));

    this.sparkleMat = new THREE.ShaderMaterial({
      vertexShader: SPARKLE_VERTEX_SHADER,
      fragmentShader: SPARKLE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 1 },
        uPixelRatio: { value: dpr },
        uSwirlPower: { value: 2.3 },
        uCamZ: { value: this.camZ },
        uPointer3D: { value: this.pointer3D },
        uPointerActive: { value: 0 },
        uSupernova: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    this.sparklePoints = new THREE.Points(this.sparkleGeo, this.sparkleMat);
    this.sparklePoints.renderOrder = 2;
    this.worldGroup.add(this.sparklePoints);
  }

  private buildConstellationOverlay(): void {
    if (!this.worldGroup) return;
    this.constellationGroup = new THREE.Group();
    this.constellationGroup.visible = this.currentStage === 'constellation';
    this.worldGroup.add(this.constellationGroup);

    const linePos = new Float32Array(DAXIAN_CONSTELLATION_EDGES.length * 6);
    const lineCol = new Float32Array(DAXIAN_CONSTELLATION_EDGES.length * 6);
    this.constellationLineGeo = new THREE.BufferGeometry();
    this.constellationLineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
    this.constellationLineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
    this.constellationLineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
    });
    this.constellationGroup.add(new THREE.LineSegments(this.constellationLineGeo, this.constellationLineMat));

    this.glassesGroup = new THREE.Group();
    const makeRoundedSquareLens = (cx: number, cy = 0.44, rx = 0.37, ry = 0.29) => {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.62) * rx;
        const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.62) * ry;
        pts.push(new THREE.Vector3(cx + sx, cy + sy, 0.24));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.LineBasicMaterial({
        color: 0xffdc6b,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
      });
      return new THREE.LineLoop(g, m);
    };
    const makeFrameBar = (ax: number, ay: number, bx: number, by: number) => {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(ax, ay, 0.24),
        new THREE.Vector3(bx, by, 0.24),
      ]);
      const m = new THREE.LineBasicMaterial({
        color: 0xffdc6b,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
      });
      return new THREE.Line(g, m);
    };

    this.glassesGroup.add(
      makeRoundedSquareLens(-0.51),
      makeRoundedSquareLens(0.51),
      makeFrameBar(-0.14, 0.50, 0.14, 0.50),
      makeFrameBar(-0.88, 0.50, -1.04, 0.46),
      makeFrameBar(0.88, 0.50, 1.04, 0.46)
    );
    this.constellationGroup.add(this.glassesGroup);

    this.starRingMesh = new THREE.Group();
    const smallRingGeo = new THREE.RingGeometry(0.034, 0.052, 24);
    const heroRingGeo = new THREE.RingGeometry(0.052, 0.076, 24);
    DAXIAN_CONSTELLATION_PTS.forEach((pt, idx) => {
      const isHero = HERO_CONSTELLATION_STARS.has(idx);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe082,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isHero ? 0.72 : 0.48,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(isHero ? heroRingGeo : smallRingGeo, mat);
      mesh.position.set(pt[0], pt[1], pt[2] + 0.04);
      mesh.userData = { starIdx: idx, isHero };
      this.starRingMesh!.add(mesh);
    });
    this.constellationGroup.add(this.starRingMesh);
    this.refreshConstellationLines();
  }

  private refreshConstellationLines(): void {
    if (!this.constellationLineGeo) return;
    const posAttr = this.constellationLineGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = this.constellationLineGeo.attributes.color as THREE.BufferAttribute;
    DAXIAN_CONSTELLATION_EDGES.forEach(([a, b], i) => {
      const pA = DAXIAN_CONSTELLATION_PTS[a];
      const pB = DAXIAN_CONSTELLATION_PTS[b];
      const bothLit = this.litStars.has(a) && this.litStars.has(b);
      const anyLit = this.litStars.has(a) || this.litStars.has(b);
      posAttr.setXYZ(i * 2, pA[0], pA[1], pA[2] + 0.03);
      posAttr.setXYZ(i * 2 + 1, pB[0], pB[1], pB[2] + 0.03);
      const r = bothLit ? 1.0 : anyLit ? 0.56 : 0.22;
      const g = bothLit ? 0.88 : anyLit ? 0.76 : 0.36;
      const bl = bothLit ? 0.42 : anyLit ? 0.94 : 0.64;
      colAttr.setXYZ(i * 2, r, g, bl);
      colAttr.setXYZ(i * 2 + 1, r, g, bl);
    });
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    if (this.starRingMesh) {
      this.starRingMesh.children.forEach((child, idx) => {
        const mesh = child as THREE.Mesh;
        const mat = mesh.material as THREE.MeshBasicMaterial;
        const lit = this.litStars.has(idx);
        const isHero = HERO_CONSTELLATION_STARS.has(idx);
        mat.color.setHex(lit ? 0xffe88c : 0x58c4ff);
        mat.opacity = lit ? (isHero ? 0.24 : 0.14) : (isHero ? 0.68 : 0.44);
        mesh.scale.setScalar(lit ? 0.92 : 0.96);
      });
    }
    if (this.glassesGroup) {
      const glassesLit = this.litStars.size >= 10;
      this.glassesGroup.children.forEach((child) => {
        const line = child as THREE.Line;
        const mat = line.material as THREE.LineBasicMaterial;
        mat.color.setHex(glassesLit ? 0xffe47a : 0x58b0ff);
        mat.opacity = glassesLit ? 0.62 : 0.38;
      });
    }
  }

  // ==================== PUBLIC STAGE & INTERACTION API ====================

  private morphCloud(
    geo: THREE.BufferGeometry | null,
    count: number,
    target: BodyBuf | SparkleBuf,
    kind: 'body' | 'sparkle',
    curT: number
  ): void {
    if (!geo) return;
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const tgtAttr = geo.attributes.aTargetPos as THREE.BufferAttribute;
    const colAAttr = geo.attributes.aColorA as THREE.BufferAttribute;
    const colBAttr = geo.attributes.aColorB as THREE.BufferAttribute;
    const sizeAttr = geo.attributes.aSize as THREE.BufferAttribute;

    const curPos = posAttr.array as Float32Array;
    const prevTgt = tgtAttr.array as Float32Array;
    const curCol = colAAttr.array as Float32Array;
    const prevCol = colBAttr.array as Float32Array;

    for (let i = 0; i < count * 3; i++) {
      curPos[i] = curPos[i] + (prevTgt[i] - curPos[i]) * curT;
      curCol[i] = curCol[i] + (prevCol[i] - curCol[i]) * curT;
    }

    tgtAttr.set(target.pos);
    colBAttr.set(target.col);
    sizeAttr.set(target.size);

    posAttr.needsUpdate = true;
    tgtAttr.needsUpdate = true;
    colAAttr.needsUpdate = true;
    colBAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;

    if (kind === 'body') {
      (geo.attributes.aAlpha as THREE.BufferAttribute).set((target as BodyBuf).alpha);
      geo.attributes.aAlpha.needsUpdate = true;
    } else {
      (geo.attributes.aRole as THREE.BufferAttribute).set((target as SparkleBuf).role);
      geo.attributes.aRole.needsUpdate = true;
    }
  }

  public transitionTo(stage: MiracleStageId, speed = 0.72): void {
    this.currentStage = stage;
    this.supernovaActive = stage === 'supernova';
    if (!this.webglAvailable || !this.bodyFormations || !this.sparkleFormations) return;

    const curT = Math.min(1, this.morphProgress);
    this.morphCloud(this.bodyGeo, BODY_COUNT, this.bodyFormations[stage], 'body', curT);
    this.morphCloud(this.sparkleGeo, SPARKLE_COUNT, this.sparkleFormations[stage], 'sparkle', curT);

    this.morphProgress = 0;
    this.morphStartMs = performance.now();
    this.morphDurationMs = Math.max(650, Math.round(1000 / Math.max(0.4, speed)));

    const swirl = stage === 'tree' ? 2.8 : stage === 'gift' ? 2.4 : 1.9;
    if (this.bodyMat) {
      this.bodyMat.uniforms.uMorph.value = 0;
      this.bodyMat.uniforms.uSwirlPower.value = swirl;
    }
    if (this.sparkleMat) {
      this.sparkleMat.uniforms.uMorph.value = 0;
      this.sparkleMat.uniforms.uSwirlPower.value = swirl;
    }

    if (this.constellationGroup) this.constellationGroup.visible = stage === 'constellation' && !this.portraitSamples;
    if (this.portraitDetailPoints) this.portraitDetailPoints.visible = stage === 'constellation';
    if (this.ornamentGroup) this.ornamentGroup.visible = stage === 'tree';
    if (this.treeAuraGroup) this.treeAuraGroup.visible = stage === 'tree';
    if (this.galaxyAuraSprite) this.galaxyAuraSprite.visible = stage === 'galaxy';
    if (this.giftAuraSprite) this.giftAuraSprite.visible = stage === 'gift';

    if (stage === 'constellation') {
      this.rotY = 0;
      this.rotX = 0.02;
      this.autoRotateSpeed = 0.0;
    } else if (stage === 'tree') {
      this.autoRotateSpeed = 0.34;
      this.rotX = 0.08;
    } else if (stage === 'galaxy') {
      this.autoRotateSpeed = 0.22;
      this.rotX = 0.14;
    } else if (stage === 'gift') {
      this.autoRotateSpeed = 0.40;
      this.rotX = 0.18;
    } else if (stage === 'supernova') {
      this.autoRotateSpeed = 0.16;
      this.supernovaAmt = 0.01;
    }
  }

  public setPalette(palette: MiraclePaletteId): void {
    this.palette = palette;
    if (!this.webglAvailable || !this.bodyFormations) return;
    const pal = PALETTE_CONFIG[palette];
    if (this.treeHeartAuraMat) this.treeHeartAuraMat.color.setHex(pal.auraHex);
    if (this.treeStarAuraMat) this.treeStarAuraMat.color.setHex(pal.starHex);
    this.buildAllFormations(null);
    if (this.opts.talismanUrl) this.sampleTalismanImage(this.opts.talismanUrl);
    this.transitionTo(this.currentStage, 1.45);
  }

  public setBloomStrength(strength: number): void {
    if (this.bloomPass) {
      this.bloomPass.strength = Math.max(0.12, Math.min(1.15, strength));
    }
  }

  public setAutoRotateSpeed(speed: number): void {
    this.autoRotateSpeed = speed;
  }

  public igniteConstellationStar(index: number): void {
    if (this.destroyed || index < 0 || index >= DAXIAN_CONSTELLATION_PTS.length) return;
    if (!this.litStars.has(index)) {
      this.litStars.add(index);
      this.refreshConstellationLines();
      const done = this.litStars.size >= DAXIAN_CONSTELLATION_PTS.length;
      if (done) this.constellationDone = true;
      this.opts.onConstellationProgress?.(this.litStars.size, DAXIAN_CONSTELLATION_PTS.length, done);
    }
  }

  public igniteConstellationCascade(originX: number, originY: number): void {
    if (this.cascadeRunning || this.constellationDone) return;
    this.cascadeRunning = true;
    const remaining = DAXIAN_CONSTELLATION_PTS.map((pt, idx) => ({
      idx,
      dist: Math.hypot(pt[0] - originX, pt[1] - originY),
    }))
      .filter((x) => !this.litStars.has(x.idx))
      .sort((a, b) => a.dist - b.dist);

    remaining.forEach((item, order) => {
      window.setTimeout(() => {
        if (this.destroyed || this.currentStage !== 'constellation') return;
        this.igniteConstellationStar(item.idx);
        if (order === remaining.length - 1) {
          this.cascadeRunning = false;
        }
      }, order * 34);
    });
    if (remaining.length === 0) {
      this.cascadeRunning = false;
    }
  }

  public igniteNextConstellationBatch(count = 4): void {
    let added = 0;
    for (let i = 0; i < DAXIAN_CONSTELLATION_PTS.length && added < count; i++) {
      if (!this.litStars.has(i)) {
        this.litStars.add(i);
        added++;
      }
    }
    this.refreshConstellationLines();
    const done = this.litStars.size >= DAXIAN_CONSTELLATION_PTS.length;
    if (done) this.constellationDone = true;
    this.opts.onConstellationProgress?.(this.litStars.size, DAXIAN_CONSTELLATION_PTS.length, done);
  }

  public completeConstellationAll(): void {
    for (let i = 0; i < DAXIAN_CONSTELLATION_PTS.length; i++) this.litStars.add(i);
    this.constellationDone = true;
    this.cascadeRunning = false;
    this.refreshConstellationLines();
    this.opts.onConstellationProgress?.(DAXIAN_CONSTELLATION_PTS.length, DAXIAN_CONSTELLATION_PTS.length, true);
  }

  public isConstellationComplete(): boolean {
    return this.constellationDone;
  }

  /** Form each keepsake out of coloured particles, with a little depth among the branches. */
  public hangOrnament(spec: OrnamentSpec, slotIdx: number): void {
    if (!this.ornamentGroup || this.ornamentSprites.has(spec.id)) return;

    const goldenAngle = 2.3999632;
    const hFrac = 0.14 + (slotIdx % 9) * 0.086;
    const y = -1.92 + hFrac * 3.82;
    const coneR = (1.0 - Math.pow(hFrac, 0.88)) * 2.40 + 0.16;
    const theta = slotIdx * goldenAngle + 0.45;
    const basePos = new THREE.Vector3(Math.cos(theta) * coneR, y, Math.sin(theta) * coneR);

    const holder = new THREE.Group();
    holder.position.copy(basePos);
    holder.scale.setScalar(0.01);
    holder.renderOrder = 3;
    this.ornamentGroup.add(holder);
    const item = {
      group: holder,
      points: null as THREE.Points | null,
      basePos,
      phase: slotIdx * 1.13,
      targetScale: 0.58,
    };
    this.ornamentSprites.set(spec.id, item);

    const image = new Image();
    image.onload = () => {
      if (this.destroyed || !holder.parent) return;
      const canvas = document.createElement('canvas');
      const resolution = 48;
      canvas.width = resolution;
      canvas.height = resolution;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(image, 0, 0, resolution, resolution);
      const pixels = ctx.getImageData(0, 0, resolution, resolution).data;
      const positions: number[] = [];
      const colors: number[] = [];
      for (let y = 0; y < resolution; y++) {
        for (let x = 0; x < resolution; x++) {
          const index = (y * resolution + x) * 4;
          if (pixels[index + 3] < 96 || Math.random() < 0.12) continue;
          positions.push((x / (resolution - 1) - 0.5), (0.5 - y / (resolution - 1)), (Math.random() - 0.5) * 0.18);
          colors.push(pixels[index] / 255, pixels[index + 1] / 255, pixels[index + 2] / 255);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const material = new THREE.PointsMaterial({
        size: 0.036, map: this.glowTex, vertexColors: true, transparent: true,
        depthTest: true, depthWrite: false, alphaTest: 0.01,
      });
      item.points = new THREE.Points(geometry, material);
      holder.add(item.points);
    };
    image.src = spec.url;
  }

  public getHungOrnamentIds(): string[] {
    return Array.from(this.ornamentSprites.keys());
  }

  public triggerBurstSpin(): void {
    this.rotVelY += 2.4;
  }

  public captureSnapshotDataUrl(): string {
    if (this.renderer) {
      if (this.composer) this.composer.render();
      try {
        return this.renderer.domElement.toDataURL('image/jpeg', 0.9);
      } catch {
        return '';
      }
    }
    return this.fallbackCanvas ? this.fallbackCanvas.toDataURL('image/jpeg', 0.88) : '';
  }

  // ==================== POINTER INTERACTION & RENDER LOOP ====================

  private updatePointer3D(clientX: number, clientY: number, triggerCascade = false): void {
    if (!this.renderer || !this.camera || !this.worldGroup) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.hitPlane, hit)) {
      this.worldGroup.worldToLocal(hit);
      this.pointer3D.copy(hit);
      // On the portrait, dragging tilts the relief instead of tearing a hole
      // through the face. Other stages keep their interactive particle force.
      this.pointerActive = this.currentStage === 'constellation' && this.portraitSamples ? 0 : 1.0;

      if (this.currentStage === 'constellation') {
        DAXIAN_CONSTELLATION_PTS.forEach((pt, idx) => {
          const dist = Math.hypot(hit.x - pt[0], hit.y - pt[1]);
          if (dist < 1.15) {
            this.igniteConstellationStar(idx);
          }
        });
        if (triggerCascade) {
          this.igniteConstellationCascade(hit.x, hit.y);
        }
      }
    }
  }

  private onResize = (): void => {
    if (this.destroyed || !this.renderer || !this.camera || !this.composer) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || 390));
    const h = Math.max(400, Math.round(rect.height || 844));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(w, h);
    if (this.bodyMat) this.bodyMat.uniforms.uPixelRatio.value = dpr;
    if (this.portraitDetailMat) this.portraitDetailMat.uniforms.uPixelRatio.value = dpr;
    if (this.sparkleMat) this.sparkleMat.uniforms.uPixelRatio.value = dpr;
  };

  private bindEvents(): void {
    if (!this.renderer) return;
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);

    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.pointerId = e.pointerId;
      this.lastPx = e.clientX;
      this.lastPy = e.clientY;
      this.dragTotal = 0;
      this.updatePointer3D(e.clientX, e.clientY, false);
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic capture
      }
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.lastPx;
      const dy = e.clientY - this.lastPy;
      this.lastPx = e.clientX;
      this.lastPy = e.clientY;
      this.dragTotal += Math.hypot(dx, dy);

      if (this.currentStage === 'constellation' && this.portraitSamples) {
        this.rotY = Math.max(-0.28, Math.min(0.28, this.rotY + dx * 0.003));
        this.rotX = Math.max(-0.18, Math.min(0.18, this.rotX + dy * 0.002));
      } else if (this.currentStage !== 'constellation') {
        this.rotY += dx * 0.0085;
        this.rotVelY = dx * 0.14;
        this.rotX = Math.max(-0.40, Math.min(0.46, this.rotX + dy * 0.0036));
      }
      const triggerWave = this.currentStage === 'constellation' && this.dragTotal > 18;
      this.updatePointer3D(e.clientX, e.clientY, triggerWave);
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      this.dragging = false;
      if (this.currentStage === 'constellation' && !this.constellationDone) {
        if (this.dragTotal < 16) {
          this.igniteConstellationCascade(this.pointer3D.x, this.pointer3D.y);
        }
      }
    };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.destroyed) return;
      const wallDt = Math.max(0.001, (now - this.lastTime) / 1000);
      const dt = Math.min(0.16, wallDt);
      this.lastTime = now;
      this.elapsed += dt;

      if (this.morphProgress < 1) {
        this.morphProgress = Math.min(1, (now - this.morphStartMs) / Math.max(1, this.morphDurationMs));
      }

      if (this.supernovaActive) {
        this.supernovaAmt = Math.min(1.5, this.supernovaAmt + dt * 0.52);
      } else {
        this.supernovaAmt = Math.max(0, this.supernovaAmt - dt * 1.6);
      }

      // Opening Gift Box blooms miniature spring Alpine valley out toward full screen!
      if (this.valleyPortalMesh && this.valleyPortalMat) {
        if (this.supernovaActive) {
          this.valleyPortalMesh.visible = true;
          const bloomT = Math.min(1, this.supernovaAmt / 0.95);
          const easeBloom = 1 - Math.pow(1 - bloomT, 3);
          const sc = 0.16 + easeBloom * 0.96;
          this.valleyPortalMesh.scale.set(sc, sc, 1);
          this.valleyPortalMat.opacity = Math.min(0.88, easeBloom * 0.88);
        } else {
          this.valleyPortalMesh.visible = false;
          this.valleyPortalMat.opacity = 0;
        }
      }

      if (!this.dragging) {
        this.pointerActive = Math.max(0, this.pointerActive - dt * 2.0);
        this.rotY += (this.autoRotateSpeed + this.rotVelY) * dt;
        this.rotVelY *= Math.pow(0.08, dt);
        if (this.currentStage === 'constellation' && this.portraitSamples) {
          this.rotY *= Math.pow(0.25, dt);
          this.rotX += (0.02 - this.rotX) * Math.min(1, dt * 1.5);
        }
      }

      if (this.worldGroup) {
        this.worldGroup.rotation.y = this.rotY;
        this.worldGroup.rotation.x += (this.rotX - this.worldGroup.rotation.x) * Math.min(1, dt * 4.5);
        this.worldGroup.updateMatrixWorld();
      }
      if (this.bgPoints) {
        this.bgPoints.rotation.y = this.elapsed * 0.018;
      }

      const auraFade = Math.max(0, Math.min(1, (this.morphProgress - 0.35) / 0.55));
      if (this.treeHeartAuraMat) {
        this.treeHeartAuraMat.opacity = (0.38 + Math.sin(this.elapsed * 1.8) * 0.06) * auraFade;
      }
      if (this.treeStarAuraMat) {
        this.treeStarAuraMat.opacity = (0.64 + Math.sin(this.elapsed * 2.8) * 0.14) * auraFade;
      }

      this.ornamentSprites.forEach((item) => {
        const cur = item.group.scale.x;
        const target = item.targetScale * (0.2 + 0.8 * auraFade);
        const next = cur + (target - cur) * Math.min(1, dt * 7.5);
        item.group.scale.setScalar(next);
        item.group.position.y = item.basePos.y + Math.sin(this.elapsed * 2.0 + item.phase) * 0.036;

        item.group.getWorldPosition(this.tmpWorldPos);
        const frontNorm = Math.max(0, Math.min(1, (this.tmpWorldPos.z + 2.2) / 4.2));
        const shade = 0.44 + frontNorm * 0.34;
        if (item.points) {
          const material = item.points.material as THREE.PointsMaterial;
          material.color.setRGB(shade, shade, shade);
          material.opacity = 0.56 + frontNorm * 0.44;
        }
        item.group.renderOrder = this.tmpWorldPos.z >= 0 ? 4 : 0;
      });

      const updateUniforms = (mat: THREE.ShaderMaterial | null) => {
        if (!mat) return;
        mat.uniforms.uTime.value = this.elapsed;
        mat.uniforms.uMorph.value = this.morphProgress;
        mat.uniforms.uPointer3D.value.copy(this.pointer3D);
        mat.uniforms.uPointerActive.value = this.pointerActive;
        mat.uniforms.uSupernova.value = this.supernovaAmt;
      };
      updateUniforms(this.bodyMat);
      updateUniforms(this.sparkleMat);
      if (this.portraitDetailMat) {
        this.portraitDetailMat.uniforms.uTime.value = this.elapsed;
        this.portraitDetailMat.uniforms.uPortraitOpacity.value = this.currentStage === 'constellation'
          ? Math.max(0, Math.min(1, (this.morphProgress - 0.35) / 0.65))
          : 0;
      }

      if (this.composer) {
        this.composer.render();
      } else if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private mountFallback2D(): void {
    const c = document.createElement('canvas');
    c.className = 'miracle3d-canvas';
    c.width = 390;
    c.height = 844;
    this.container.innerHTML = '';
    this.container.appendChild(c);
    this.fallbackCanvas = c;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const pts = Array.from({ length: 420 }, (_, i) => ({
      a: i * 0.31,
      h: i / 420,
      r: (1 - i / 420) * 125,
    }));

    const draw = (now: number) => {
      if (this.destroyed) return;
      const t = now * 0.001;
      ctx.fillStyle = '#040715';
      ctx.fillRect(0, 0, c.width, c.height);
      pts.forEach((p, idx) => {
        const ang = p.a + t * 0.8;
        const x = c.width * 0.5 + Math.cos(ang) * p.r;
        const y = c.height * 0.72 - p.h * 340;
        ctx.fillStyle = idx % 3 === 0 ? '#ffd86b' : '#28c882';
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
      this.rafId = requestAnimationFrame(draw);
    };
    this.rafId = requestAnimationFrame(draw);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);

    this.ornamentSprites.forEach(({ group }) => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Points) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        } else if (obj instanceof THREE.Sprite) {
          obj.material.map?.dispose();
          obj.material.dispose();
        } else if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
    });
    this.ornamentSprites.clear();

    this.glowTex?.dispose();
    this.portraitDetailGeo?.dispose();
    this.portraitDetailMat?.dispose();
    this.treeHeartAuraMat?.dispose();
    this.treeStarAuraMat?.dispose();
    (this.galaxyAuraSprite?.material as THREE.Material | undefined)?.dispose();
    (this.giftAuraSprite?.material as THREE.Material | undefined)?.dispose();
    if (this.nightBackdropMesh) {
      this.nightBackdropMesh.geometry.dispose();
      const m = this.nightBackdropMesh.material as THREE.MeshBasicMaterial;
      m.map?.dispose();
      m.dispose();
    }
    if (this.valleyPortalMesh) {
      this.valleyPortalMesh.geometry.dispose();
      const m = this.valleyPortalMesh.material as THREE.MeshBasicMaterial;
      m.map?.dispose();
      m.dispose();
    }

    this.bodyGeo?.dispose();
    this.bodyMat?.dispose();
    this.sparkleGeo?.dispose();
    this.sparkleMat?.dispose();
    this.constellationLineGeo?.dispose();
    this.constellationLineMat?.dispose();
    this.bgPoints?.geometry.dispose();
    (this.bgPoints?.material as THREE.Material | undefined)?.dispose();

    this.composer?.dispose();
    this.renderer?.dispose();
    this.container.innerHTML = '';
  }
}
