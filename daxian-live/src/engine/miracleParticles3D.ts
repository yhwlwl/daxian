import {firLights} from './firLights';
import {orbit,seed,diskScale,makeNebula} from './starlight';
import {createPortrait,createOrbit,readPortrait} from './starPortrait';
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

export interface MiracleEngineOptions {
  sourcePaper?:ImageData|null;
  launching?:boolean;
  talismanUrl?: string | null;
  initialStage?: MiracleStageId;
  palette?: MiraclePaletteId;
}

// Dual-pass GPU particle budget:
// - BODY_COUNT (NormalBlending): saturated lush volumetric emerald pine boughs, ruby velvet gift, deep sapphire/amethyst nebula
// - SPARKLE_COUNT (AdditiveBlending): blazing liquid-gold helical garlands, 4-point cinema star baubles, radiant crown star, magic rings
const BODY_COUNT = 9200;
const SPARKLE_COUNT = 4400;
const BG_STAR_COUNT = 6100;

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
    foliageA: [0.015, 0.18, 0.15],
    foliageB: [0.09, 0.73, 0.44],
    frost: [0.74, 0.94, 0.96],
    ribbonA: [1.0, 0.82, 0.30],
    ribbonB: [1.0, 0.52, 0.24],
    accentA: [1.0, 0.20, 0.30],
    accentB: [0.36, 0.84, 1.0],
    auraHex: 0x0c5e40,
    starHex: 0xffd768,
  },
  aurora: {
    foliageA: [0.055, 0.085, 0.38],
    foliageB: [0.28, 0.81, 1.0],
    frost: [0.80, 0.96, 1.0],
    ribbonA: [0.74, 0.96, 1.0],
    ribbonB: [0.64, 0.44, 1.0],
    accentA: [1.0, 0.84, 0.42],
    accentB: [0.46, 1.0, 0.82],
    auraHex: 0x653ac8,
    starHex: 0xffc578,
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
  uniform float uVeil;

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
    vAlpha = uVeil * clamp(aAlpha * (0.68 + 0.32 * depthShade) + pointerBoost * 0.2, 0.0, 0.95);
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
  uniform float uVeil;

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

  uniform float crown;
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
    // Keep the crown legible even when the tree turns edge-on.
    if (gl_VertexID >= 2450 && gl_VertexID < 3180 && crown>0.) {
      vec4 pivot=modelViewMatrix*vec4(0.,2.86,0.,1.);
      vec3 local=pos-vec3(0.,2.86,0.);
      mvPosition.xyz=mix(mvPosition.xyz,pivot.xyz+local*length(modelViewMatrix[0].xyz),crown);
    }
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
    vAlpha = uVeil * clamp(roleAlpha * (0.76 + twinkle * 0.28) * depthFade + pointerBoost * 0.35, 0.12, 1.0);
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
  private bloomLevel=.58;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private worldGroup: THREE.Group | null = null;
  private ornamentGroup: THREE.Group | null = null;

  // Soft volumetric glow sprites (zero geometric polygon seams!)
  private glowTex: THREE.CanvasTexture | null = null;
  private lights?:ReturnType<typeof firLights>;
  private treeAuraGroup: THREE.Group | null = null;
  private treeHeartAuraMat: THREE.SpriteMaterial | null = null;
  private treeStarAuraMat: THREE.SpriteMaterial | null = null;
  private clouds?:ReturnType<typeof makeNebula>;
  private loaded=false;
  private paperTime=1;
  private paperRect=new THREE.Vector4();
  private skyAngle=new THREE.Euler();
  private skyZoom=1;
  private skyAge=0;
  private skyExit=false;
  private previous:MiracleStageId='galaxy';

  public flyFromPaper(time:number,x:number,y:number,w:number,h:number){
    this.paperTime=time;
    const a=this.container.clientWidth||1,b=this.container.clientHeight||1;
    this.paperRect.set(2*x/a-1,1-2*y/b,2*w/a,-2*h/b);
  }
  public moveTo(host:HTMLElement){
    const canvas=this.renderer?.domElement||this.fallbackCanvas;
    if(canvas)host.appendChild(canvas);
    this.container=host;
    this.paperTime=1;
    this.onResize();
  }
  private galaxyAuraSprite: THREE.Sprite | null = null;
  private giftAuraSprite: THREE.Sprite | null = null;

  // Dual GPU particle clouds
  private bodyPoints: THREE.Points | null = null;
  private bodyGeo: THREE.BufferGeometry | null = null;
  private bodyMat: THREE.ShaderMaterial | null = null;

  private sparklePoints: THREE.Points | null = null;
  private sparkleGeo: THREE.BufferGeometry | null = null;
  private sparkleMat: THREE.ShaderMaterial | null = null;

  private portrait?: ReturnType<typeof createPortrait>;
  private portraitExit = false;
  private orbit?: ReturnType<typeof createOrbit>
  private lensClock=0
  private readonly reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
  public get starRevealed(){return this.reduced||this.lensClock>=6.78}
  public get revealClock(){return this.lensClock}
  private readonly lifetime = new AbortController();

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

  private reduceSky=matchMedia('(prefers-reduced-motion:reduce)').matches;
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

  private textureLoader = new THREE.TextureLoader();
  private ornamentSprites = new Map<
    string,
    { group: THREE.Group; sprite: THREE.Sprite; basePos: THREE.Vector3; phase: number; targetScale: number }
  >();

  constructor(container: HTMLElement, opts: MiracleEngineOptions = {}) {
    this.container = container;
    this.opts = opts;
    this.palette = opts.palette || 'classic';
    this.currentStage = opts.initialStage || 'talisman';
    this.previous=this.currentStage;

    this.paperTime=opts.launching?0:1;
    this.initWebGL();
  }

  private initWebGL(): void {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(300, Math.round(rect.width || 390));
    const height = Math.max(240, Math.round(rect.height || 844));
    const dpr = Math.min(2, window.devicePixelRatio || 1, 1920 / Math.max(width, height));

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
    this.frameSky(width, height);
    this.buildBackgroundCosmos();
    this.buildVolumetricAuras();
    this.buildAllFormations(null);
    this.buildParticleClouds(dpr);

    this.ornamentGroup = new THREE.Group();
    this.ornamentGroup.visible = this.currentStage === 'tree';
    this.worldGroup.add(this.ornamentGroup);

    this.prepareStars();
    void this.loadPortrait();

    if(this.currentStage==='galaxy'){this.rotX=0;this.autoRotateSpeed=0}
    if (this.opts.talismanUrl && this.currentStage==='talisman') {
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
      map: nightTex, transparent:true,
      color: 0x4c5d80,
      fog: false,
      depthWrite: false,
    });
    this.nightBackdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), nightMat);
    this.nightBackdropMesh.position.set(0, -0.4, -18);
    this.nightBackdropMesh.renderOrder = -10;
    this.scene.add(this.nightBackdropMesh);

    // Expanding spring Alpine valley portal revealed from Gift Box -> continuous into Act 6!
    const bloomTex = this.textureLoader.load('./assets/v56b/'+(aspect>=1?'wide':'tall')+'Snow.webp');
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
    this.galaxyAuraSprite.scale.set(3.5, 2.5, 1);
    this.galaxyAuraSprite.visible = this.currentStage === 'galaxy';
    this.worldGroup.add(this.galaxyAuraSprite);
    this.clouds=makeNebula();
    this.worldGroup.add(this.clouds);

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
      const r = 24 + Math.random() * 22;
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
      size: 0.042,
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
        const star=orbit(i);
        bGalaxy.pos.set([star.x,star.y+.12,star.z],i3);
        const heat=Math.exp(-star.r*1.32);
        const lilac=star.arm===1||seed(i+5000)<.15;
        bGalaxy.col.set([.13+.84*heat+(lilac?.25:0),.44+.32*heat,1-.60*heat],i3);
        bGalaxy.size[i]=2.9+seed(i+5100)**4*5.8;
        bGalaxy.alpha[i]=.54+.24*heat;
      }

      // Dust drifting behind the portrait. Gets a sculpted silhouette on load.
      bConstellation.pos.set([Math.sin(i)*3,Math.sin(i*39)*3.6,-1.8],i3);
      bConstellation.col.set([.55,.48,.31],i3);
      bConstellation.size[i]=2.8;
      bConstellation.alpha[i]=.31;

      // ---- 4A. CROWN JEWEL: 9,200 LUSH SCULPTED EMERALD-JADE PINE BOUGH PARTICLES! ----
      {
        if (i < 8600) {
          // Stagger whorls and hang individual sprays from a curved branch.
          // More samples go to the much longer lower tiers.
          const tier=Math.floor(11*(1-Math.sqrt(1-i/8600)));
          const f=tier/11, count=15-Math.floor(8*f);
          const arm=i%count, axis=arm*2*Math.PI/count+tier*2.4;
          const reach=.87+.13*Math.sin(arm*17.7+tier*7.6);
          const radialFill=Math.pow(Math.random(),.54);
          const side=(Math.random()-.5)*2;
          const angle=axis+side*3.9/count*(1.21-radialFill*.93)+.07*Math.sin(5*radialFill+axis);
          const r=(2.24-2.09*f)*radialFill*reach;
          const y=-1.28+3.94*f+(1-f)*.15*Math.cos(arm*4.25+tier);
          const tipDroop=(1.03-.73*f)*radialFill**1.58*(.91+.33*Math.sin(3*axis+tier))
            +.24*Math.abs(side)+Math.random()*.17;

          bTree.pos[i3] = Math.cos(angle) * r;
          bTree.pos[i3 + 1] = y - tipDroop + (Math.random() - 0.5) * 0.08;
          bTree.pos[i3 + 2] = Math.sin(angle) * r;

          const edgeMix = Math.min(1, Math.pow(radialFill, 2.1));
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
            if(this.palette==='aurora'){
              const lilac=.5+.5*Math.sin(y*2.9+angle*2);
              bTree.col[i3]+=.43*lilac*radialFill;
              bTree.col[i3+1]*=1-.52*lilac;
            }
            bTree.size[i] = 4.7 + edgeMix * 3.6;
            bTree.alpha[i] = 0.58 + edgeMix * 0.30;
          }
        } else {
          // Warm dark cedar pine trunk beneath bottom skirt
          const j = i - 8600;
          const ang = Math.random() * Math.PI * 2;
          const yNorm = j / 600;
          const r = (0.28 + (1 - yNorm) * 0.10) * Math.sqrt(Math.random());
          bTree.pos[i3] = Math.cos(ang) * r;
          bTree.pos[i3 + 1] = -2.47 + yNorm * 1.16;
          bTree.pos[i3 + 2] = Math.sin(ang) * r;
          bTree.col[i3] = 0.44; bTree.col[i3 + 1] = 0.24; bTree.col[i3 + 2] = 0.12;
          bTree.size[i] = 6.2;
          bTree.alpha[i] = 0.78;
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
        const star=orbit(i+BODY_COUNT);
        const isCore=star.core,arm=star.arm;
        sGalaxy.pos.set([star.x,star.y+.12,star.z],i3);
        if (isCore) {
          sGalaxy.col[i3] = 1.0; sGalaxy.col[i3 + 1] = 0.84; sGalaxy.col[i3 + 2] = 0.42;
          sGalaxy.size[i] = i % 6 === 0 ? 8.6 : 3.5;
          sGalaxy.role[i] = i % 6 === 0 ? 0.94 : 0.48;
        } else if (i % 23 === 0) {
          // Brilliant 4-point diamond foreground star in spiral arms
          sGalaxy.col[i3] = arm % 2 === 0 ? 0.68 : 1.0;
          sGalaxy.col[i3 + 1] = arm % 2 === 0 ? 0.90 : 0.86;
          sGalaxy.col[i3 + 2] = arm % 2 === 0 ? 1.0 : 0.64;
          sGalaxy.size[i] = 6.3 + seed(i+97) * 4.1;
          sGalaxy.role[i] = 0.96;
        } else {
          sGalaxy.col[i3] = arm % 2 === 0 ? 0.38 : 0.92;
          sGalaxy.col[i3 + 1] = arm % 2 === 0 ? 0.78 : 0.54;
          sGalaxy.col[i3 + 2] = 1.0;
          sGalaxy.size[i] = 2.1 + seed(i+173) * 1.9;
          sGalaxy.role[i] = 0.45;
        }
      }

      const angle=i*2.39996, radius=2.1+1.55*Math.abs(Math.sin(i*13.5));
      sConstellation.pos.set([Math.cos(angle)*radius,Math.sin(angle)*radius*1.04,-1.1+Math.cos(i)],i3);
      sConstellation.col.set(i%3?[.32,.43,.68]:[1,.78,.4],i3);
      sConstellation.size[i]=i%41===0?8:2.3;
      sConstellation.role[i]=i%41===0?.83:.24;

      // ---- 4B. CHRISTMAS TREE BLAZING GARLANDS + JEWEL BAUBLES + RADIANT CROWN STAR + MAGIC RINGS ----
      {
        if (i < 1850) {
          // Twin Counter-Rotating Liquid-Gold & Rose-Amber Helical Light Garlands!
          const isRibbonA = i < 1080;
          const frac = isRibbonA ? i / 1080 : (i - 1080) / 770;
          const turns = 3.6;
          const ang = frac * Math.PI * 2 * turns + (isRibbonA ? 0 : .35);
          const y = -1.92 + frac * 4.41 + .16*(1-frac)*Math.sin(ang*3);
          const r = (1.0 - Math.pow(frac, 0.88)) * 2.00 + 0.07;
          const spread = (Math.random() - 0.5) * 0.08;

          sTree.pos[i3] = Math.cos(ang) * (r + spread);
          sTree.pos[i3 + 1] = y + (Math.random() - 0.5) * 0.06;
          sTree.pos[i3 + 2] = Math.sin(ang) * (r + spread);

          const rc = isRibbonA ? pal.ribbonA : pal.ribbonB;
          sTree.col[i3] = rc[0]; sTree.col[i3 + 1] = rc[1]; sTree.col[i3 + 2] = rc[2];
          sTree.size[i] = isRibbonA ? 4.2 : 3.5;
          sTree.role[i] = 0.64;
        } else if (i < 2450) {
          // 600 Sparkling Jewel Fairy Bauble Orbs with 4-point optical cinema star flares!
          const frac = Math.pow(Math.random(), 0.76);
          const y = -2.01 + frac * 4.39;
          const ang = Math.random() * Math.PI * 2;
          const r = (1.0 - Math.pow(frac, 0.88)) * 1.91 + 0.08;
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
          sTree.size[i] = 6.2 + Math.random() * 4.2;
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
          sTree.size[i] = j % 5 === 0 ? 6.2 : 3.8;
          sTree.role[i] = j % 5 === 0 ? 0.98 : 0.68;
        } else if (i < 3960) {
          // Scattered falling needles, with no horizontal floor.
          const ang=Math.random()*Math.PI*2;
          const r=.22+Math.random()*1.82;
          sTree.pos[i3]=Math.cos(ang)*r;
          sTree.pos[i3+1]=-1.78-.52*r*Math.random()-.93*Math.random()**3;
          sTree.pos[i3+2]=Math.sin(ang)*r;
          const warm = i % 3 === 0;
          sTree.col[i3] = warm ? 1.0 : 0.42;
          sTree.col[i3 + 1] = warm ? 0.82 : 0.78;
          sTree.col[i3 + 2] = warm ? 0.34 : 1.0;
          sTree.size[i] = warm ? 4.8 : 3.4;
          sTree.role[i] = warm ? 0.60 : 0.35;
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
        uVeil:{value:1},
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
        crown:{value:0},
        uVeil:{value:1},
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

  private prepareStars(){
    this.portrait=createPortrait(this.bodyFormations!.tree,this.opts.sourcePaper);
    this.portrait.visible=false;
    this.worldGroup?.add(this.portrait);
    if(this.webglAvailable){
      this.lights=firLights(this.bodyFormations!.tree.pos);
      this.worldGroup?.add(this.lights);
      this.orbit=createOrbit();
      this.portrait.add(this.orbit);
    }
  }
  private async loadPortrait() {
    for(let attempt=0;attempt<2;attempt++){
      try{
        const {pos,rgb,seed:marks}=await readPortrait(this.lifetime.signal,attempt>0);
        if(this.destroyed)return;
        const geo=this.portrait!.geometry;
        if(pos.length!==geo.attributes.position.array.length)continue;
        for(const [k,v] of Object.entries({position:pos,tint:rgb,seed:marks})){
          const attr=geo.getAttribute(k) as THREE.BufferAttribute;
          attr.set(v);attr.needsUpdate=true;
        }
        this.loaded=true;
        for(const buf of [this.bodyFormations!.constellation,this.sparkleFormations!.constellation]){
          for(let i=0;i<buf.size.length;i++){
            const j=(i*7)%(pos.length/3);
            for(let k=0;k<3;k++){
              buf.pos[i*3+k]=pos[3*j+k];
              buf.col[i*3+k]=rgb[3*j+k];
            }
          }
        }
        return;
      }catch{if(this.destroyed)return}
    }
  }

  public get portraitReady(){return this.loaded}
  public async retryPortrait(){if(!this.loaded)await this.loadPortrait()}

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

    this.skyExit=this.currentStage==='galaxy'&&stage==='constellation';
    if(stage==='constellation'){
      this.lensClock=this.reduced?9:0;
      if(this.worldGroup){
        this.skyAngle.copy(this.worldGroup.rotation);
        this.skyZoom=this.worldGroup.scale.x;
      }
    }
    this.previous=this.currentStage;
    this.portraitExit=this.currentStage==='constellation' && stage!=='constellation';
    this.currentStage = stage;
    this.dragging=false;this.pointerActive=0;
    this.supernovaActive = stage === 'supernova';
    if (!this.bodyFormations || !this.sparkleFormations) return;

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

    if (this.ornamentGroup) this.ornamentGroup.visible = stage === 'tree';
    if (this.treeAuraGroup) this.treeAuraGroup.visible = stage === 'tree';
    if (this.galaxyAuraSprite) this.galaxyAuraSprite.visible = stage === 'galaxy'||this.skyExit;
    if (this.giftAuraSprite) this.giftAuraSprite.visible = stage === 'gift';

    if(stage!=='constellation'&&this.camera){
      this.camera.position.set(0,.25,this.camZ)
      this.camera.lookAt(0,.12,0)
      if(this.nightBackdropMesh)(this.nightBackdropMesh.material as THREE.MeshBasicMaterial).color.setHex(0x4c5d80)
    }
    if (stage === 'constellation') {
      this.rotY = this.rotVelY = 0;
      this.rotX = 0;
      this.autoRotateSpeed = 0.0;
    } else if (stage === 'tree') {
      this.autoRotateSpeed = 0.34;
      this.rotX = 0.08;
    } else if (stage === 'galaxy') {
      this.autoRotateSpeed = 0;
      this.rotX = 0;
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
      this.bloomLevel = this.bloomPass.strength = Math.max(0.12, Math.min(1.15, strength));
    }
  }

  public setAutoRotateSpeed(speed: number): void {
    this.autoRotateSpeed = speed;
  }

  public hangOrnament(spec: OrnamentSpec, slotIdx: number): void {
    if (!this.ornamentGroup || this.ornamentSprites.has(spec.id)) return;
    const tex = this.textureLoader.load(spec.url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color: 0xc2c2c2,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);

    const goldenAngle = 2.3999632;
    const hFrac = 0.14 + (slotIdx % 9) * 0.086;
    const y = -1.92 + hFrac * 3.82;
    const coneR = (1.0 - Math.pow(hFrac, 0.88)) * 1.85 + 0.04;
    const theta = slotIdx * goldenAngle + 0.45;
    const basePos = new THREE.Vector3(Math.cos(theta) * coneR, y, Math.sin(theta) * coneR);

    const holder = new THREE.Group();
    holder.position.copy(basePos);
    holder.scale.setScalar(0.01);
    holder.renderOrder = 3;
    holder.add(sprite);

    const hookMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffdc78 })
    );
    hookMesh.position.y = 0.46;
    holder.add(hookMesh);

    this.ornamentGroup.add(holder);
    this.ornamentSprites.set(spec.id, {
      group: holder,
      sprite,
      basePos,
      phase: slotIdx * 1.13,
      targetScale: 0.41,
    });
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
      this.pointerActive = 1.0;

    }
  }

  // Shift the optical centre into the open side of a landscape HUD.
  // Keep the entire drawing surface interactive, including behind the dialogue.
  private frameSky(width: number, height: number) {
    if (!this.camera || !this.nightBackdropMesh) return;
    const ratio = width / height;
    const offset = ratio >= 1.2 ? .17 : 0;
    this.camera.setViewOffset(width, height, width * offset, 0, width, height);
    const plane = this.nightBackdropMesh;
    const span = 25 * Math.max(1, ratio);
    plane.scale.x = span / (plane.geometry as THREE.PlaneGeometry).parameters.width;
    plane.scale.y = Math.max(1,span/(25*9/16));
    plane.position.y = -.4-(plane.scale.y-1)*8;
    plane.position.x = span * offset;
  }

  private onResize = (): void => {
    if (this.destroyed || !this.renderer || !this.camera || !this.composer) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || 390));
    const h = Math.max(240, Math.round(rect.height || 844));
    const dpr = Math.min(2, window.devicePixelRatio || 1, 1920 / Math.max(w, h));
    if(this.valleyPortalMat&&(this.camera.aspect>=1)!==(w>=h)){
      this.valleyPortalMat.map?.dispose()
      const next=this.textureLoader.load('./assets/v56b/'+(w>=h?'wide':'tall')+'Snow.webp')
      next.colorSpace=THREE.SRGBColorSpace;this.valleyPortalMat.map=next
    }
    this.frameSky(w, h);
    this.camZ=this.camera.aspect<.72?11.4:8.5;
    this.camera.position.z=this.camZ;
    this.camera.lookAt(0,.12,0);
    if(this.worldGroup)this.worldGroup.position.y=this.camera.aspect<.72?.66:.1;
    for(const mat of [this.bodyMat,this.sparkleMat])if(mat)mat.uniforms.uCamZ.value=this.camZ;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(w, h);
    if (this.bodyMat) this.bodyMat.uniforms.uPixelRatio.value = dpr;
    if (this.sparkleMat) this.sparkleMat.uniforms.uPixelRatio.value = dpr;
  };

  private bindEvents(): void {
    if (!this.renderer) return;
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);

    dom.addEventListener('pointerdown', (e) => {
      if(this.dragging||(this.currentStage==='constellation'&&!this.starRevealed))return;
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

      if (this.currentStage === 'constellation') {
        this.rotY=THREE.MathUtils.clamp(this.rotY+dx*.003,-.26,.26);
        this.rotX=THREE.MathUtils.clamp(this.rotX+dy*.002,-.09,.09);
      } else {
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
    };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);
    dom.addEventListener('lostpointercapture',endDrag);
    document.addEventListener('visibilitychange',()=>{this.dragging=false;this.pointerActive=0},{signal:this.lifetime.signal});
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.destroyed) return;
      const wallDt = Math.max(0.001, (now - this.lastTime) / 1000);
      const dt = Math.min(0.16, wallDt);
      this.lastTime = now;
      this.elapsed += dt;

      if(this.currentStage==='constellation'&&!document.hidden&&this.loaded)this.lensClock+=dt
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
      }

      const smooth=THREE.MathUtils.smoothstep;
      const sky=this.currentStage==='galaxy';
      const face=this.currentStage==='constellation';
      const exiting=this.portraitExit&&this.morphProgress<1;
      const clock=this.lensClock;
      const phase=face?Math.min(1,clock/4.8):exiting?1:0;
      const settle=smooth(phase,0,.86);
      const opening=smooth(this.paperTime,.3,1);
      const skyWeight=sky?opening:this.skyExit?1-settle:0;
      const aspect=this.camera!.aspect;
      const fit=Math.min(1,aspect*1.86,this.camZ/11.4);
      const canvas=this.renderer!.domElement;
      if(sky&&!this.reduced)this.skyAge+=dt;
      if(face&&!this.dragging){
        this.rotY*=Math.exp(-dt*3.1);
        this.rotX*=Math.exp(-dt*3.1);
      }
      const portrait=this.portrait!;
      portrait.visible=sky||face||exiting;
      if(portrait.visible){
        const u=portrait.material.uniforms;
        u.t.value=this.reduced?0:this.elapsed;
        u.phase.value=phase;
        u.reveal.value=clock;
        u.toTree.value=exiting?this.morphProgress:0;
        u.paper.value=this.paperTime;
        u.rect.value.copy(this.paperRect);
        u.fit.value=fit;
        u.quiet.value=this.reduced?1:0;
        u.pixels.value=Math.max(.65,Math.min(2.15,canvas.height/930));
        u.force.value=this.pointerActive;
        u.touch.value.copy(this.pointer3D);
        u.size.value=Math.max(.48,canvas.height*fit/844);
        if(this.orbit){
          this.orbit.scale.setScalar(fit);
          const o=this.orbit.material.uniforms;
          o.clock.value=clock;
          o.presence.value=face&&!this.reduced?smooth(clock,2.8,4.3):0;
          o.size.value=u.size.value;
          o.touch.value.copy(u.touch.value).divideScalar(fit);
          o.power.value=u.force.value;
        }
      }
      if(this.worldGroup){
        const group=this.worldGroup;
        if(sky){
          const age=this.skyAge;
          group.rotation.set(this.rotX+.135*Math.sin(age*.28)*opening,
            this.rotY+.235*Math.sin(age*.23)*opening,.075*Math.sin(age*.31)*opening);
          group.scale.setScalar(diskScale(aspect)*(1+.036*Math.sin(age*.5)));
        }else if(face){
          // Remember the exact view on release, including a user-made rotation.
          const left=this.skyExit?1-settle:0;
          group.rotation.set(this.rotX+left*this.skyAngle.x,
            this.rotY+left*(this.skyAngle.y%(2*Math.PI)),left*this.skyAngle.z);
          group.scale.setScalar(1+left*(this.skyZoom-1)+.085*Math.sin(phase*Math.PI));
        }else{
          group.rotation.x+=(this.rotX-group.rotation.x)*Math.min(1,dt*4.5);
          group.rotation.y=this.rotY;
          group.rotation.z=0;
          const treeMix=this.currentStage==='tree'?smooth(this.morphProgress,0,1):this.previous==='tree'?1-smooth(this.morphProgress,0,1):0;
          group.scale.setScalar(1+treeMix*(Math.min(1,aspect*2.04,this.camZ/10.3)-1));
          if(this.sparkleMat)this.sparkleMat.uniforms.crown.value=treeMix;
        }
        group.updateMatrixWorld();
      }
      if(this.nightBackdropMesh){
        const night=this.nightBackdropMesh.material as THREE.MeshBasicMaterial;
        night.opacity=(sky||this.skyExit) ? .45*smooth(this.paperTime,.78,1)+.55*settle : 1;
        night.color.setHex(0x4c5d80);
      }
      if(this.clouds){
        this.clouds.visible=skyWeight>0;
        this.clouds.material.uniforms.time.value=this.reduced?0:this.elapsed;
        this.clouds.material.uniforms.strength.value=skyWeight;
      }
      if(this.galaxyAuraSprite){
        this.galaxyAuraSprite.visible=skyWeight>0;
        this.galaxyAuraSprite.material.opacity=.34*skyWeight;
      }
      if(this.bgPoints){
        this.bgPoints.rotation.y=this.elapsed*.012;
        (this.bgPoints.material as THREE.PointsMaterial).opacity=.72*opening;
      }
      // The portrait carries the full spiral. Hand its light to the tree
      // only once the new evergreen needles are already in motion.
      const veil=sky||face?0:exiting?smooth(this.morphProgress,.12,.83):1;
      if(this.bodyPoints)this.bodyPoints.visible=veil>0;
      if(this.sparklePoints)this.sparklePoints.visible=veil>0;

      if(this.lights){
        const weight=this.currentStage==='tree'?smooth(this.morphProgress,.36,.94):
          this.previous==='tree'?1-smooth(this.morphProgress,0,.42):0;
        this.lights.visible=weight>0&&this.palette==='aurora';
        const u=this.lights.material.uniforms;
        u.clock.value=this.reduced?0:this.elapsed;
        u.presence.value=weight;
        u.resolution.value=Math.min(1.8,canvas.height/900);
      }
      const auraFade = Math.max(0, Math.min(1, (this.morphProgress - 0.35) / 0.55));
      if (this.treeHeartAuraMat) {
        this.treeHeartAuraMat.opacity = (0.24 + Math.sin(this.elapsed * 1.8) * 0.06) * auraFade;
      }
      if (this.treeStarAuraMat) {
        this.treeStarAuraMat.opacity = (0.32 + Math.sin(this.elapsed * 2.8) * 0.08) * auraFade;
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
        item.sprite.material.color.setRGB(shade, shade, shade);
        item.sprite.material.opacity = 0.10 + frontNorm * 0.90;
        item.group.renderOrder = this.tmpWorldPos.z >= 0 ? 4 : 0;
      });

      const updateUniforms = (mat: THREE.ShaderMaterial | null) => {
        if (!mat) return;
        mat.uniforms.uTime.value = this.elapsed;
        mat.uniforms.uVeil.value=veil;
        mat.uniforms.uMorph.value = this.morphProgress;
        mat.uniforms.uPointer3D.value.copy(this.pointer3D);
        mat.uniforms.uPointerActive.value = this.pointerActive;
        mat.uniforms.uSupernova.value = this.supernovaAmt;
      };
      updateUniforms(this.bodyMat);
      updateUniforms(this.sparkleMat);

      if(this.bloomPass){
        this.bloomPass.strength=THREE.MathUtils.lerp((face?.22:this.currentStage==="tree"?this.bloomLevel*.68:this.bloomLevel),.31,sky?1:(this.skyExit?1-settle:0));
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

    // Project the same stage data on devices without usable WebGL2.
    this.buildAllFormations(null);
    this.prepareStars();
    void this.loadPortrait();
    if(this.opts.talismanUrl&&this.currentStage==='talisman')this.sampleTalismanImage(this.opts.talismanUrl);
    const sky = new Image();
    sky.src = ASSETS.world.alpsNight;
    // Reduced density on software-only devices, with the same stable
    // correspondence for each sampled paper fibre, orbit and portrait point.
    const attrs=this.portrait!.geometry.attributes;
    const sources=attrs.info.array, disk=attrs.galaxy.array;
    const smooth=THREE.MathUtils.smoothstep;
    const count=BODY_COUNT+SPARKLE_COUNT;
    const ids=Array.from({length:count},(_,i)=>i*3);
    const births=ids.map(i=>{
      const q=(sources[4*i+1]-.5+.86+(sources[4*i]-.5)*.39)/1.89;
      return .035+.38*(.5-Math.sin(Math.asin(1-2*q)/3));
    });
    const colors=new Map<number,string>();
    const color=(r:number,g:number,b:number)=>{
      const ch=(v:number)=>Math.min(31,Math.floor(Math.sqrt(Math.max(0,v))*31));
      const key=(ch(r)<<10)+(ch(g)<<5)+ch(b);
      if(!colors.has(key))colors.set(key,'rgb('+ch(r)*8+','+ch(g)*8+','+ch(b)*8+')');
      return colors.get(key)!;
    };
    let lastFrame = 0;
    c.onpointerdown = e => {
      c.setPointerCapture(e.pointerId);
      this.pointerId = e.pointerId;
      this.dragging = true;
    };
    c.onpointermove = e => {
      if(this.dragging && this.pointerId === e.pointerId) this.rotY += e.movementX * .009;
    };
    c.onlostpointercapture = () => {this.dragging=false};
    const started=performance.now();
    const draw = (now:number) => {
      if(this.destroyed) return;
      this.rafId = requestAnimationFrame(draw);
      if(document.hidden || now - lastFrame < 40) return;
      const dt=Math.min(.15,(now-lastFrame)/1000);
      lastFrame=now;
      const stage=this.currentStage;
      if(stage==='constellation'&&this.loaded)this.lensClock+=dt;
      const t=this.reduced?0:(now-started)*.001;
      const W=Math.max(1,Math.round(760*c.clientWidth/Math.max(1,c.clientHeight))),H=760;
      if(c.width!==W||c.height!==H){c.width=W;c.height=H}
      const wide=W/H>=1.2,cam=W/H<.72?11.4:8.5,fit=diskScale(W/H);
      const cx=W*(wide?.33:.5),cy=H*(W/H<.72?.431:.486);
      const arc=stage==='constellation'?Math.min(1,this.lensClock/4.8):Math.min(1,(now-this.morphStartMs)/this.morphDurationMs);
      const skyFraction=stage==='galaxy'?1:this.previous==='galaxy'?1-smooth(arc,0,1):0;
      ctx.fillStyle='#040715';ctx.fillRect(0,0,W,H);
      if(sky.naturalWidth){
        const s=Math.max(W/sky.naturalWidth,H/sky.naturalHeight);
        ctx.globalAlpha=(.38-.2*skyFraction)*smooth(this.paperTime,.78,1);
        ctx.drawImage(sky,(W-sky.naturalWidth*s)/2,(H-sky.naturalHeight*s)/2,sky.naturalWidth*s,sky.naturalHeight*s);
        ctx.globalAlpha=1;
      }
      if(!this.dragging)this.rotY*=.94;
      if(skyFraction>0){
        const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,H*.34);
        glow.addColorStop(0,'#ffe1a4');glow.addColorStop(.18,'#c7905b99');
        glow.addColorStop(.52,'#48468f55');glow.addColorStop(1,'#4233ae00');
        ctx.globalAlpha=skyFraction*smooth(this.paperTime,.34,1);
        ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
      }
      const yaw=this.rotY+Math.sin(.28*t)*.26*skyFraction+.26*t*(stage==='tree'?smooth(arc,0,1):this.previous==='tree'?1-smooth(arc,0,1):0);
      const ca=Math.cos(yaw),sa=Math.sin(yaw);
      const faceFit=Math.min(1,W/H*1.86,cam/11.4);
      const lookup=(id:MiracleStageId,i:number,j:number)=>{
        if(id==='galaxy'){
          const r=sources[j*4+2],f=smooth(r,.25,2),v=seed(j);
          return [disk[3*j]*fit,disk[3*j+1]*fit,disk[3*j+2]*fit,1-.86*f+.44*v,.67-.24*f,.24+.76*f,.8+v**5*1.68];
        }
        if(id==='constellation'){
          const p=attrs.position.array,rgb=attrs.tint.array,k=j*3;
          return [p[k]*faceFit,p[k+1]*faceFit,p[k+2]*faceFit,rgb[k],rgb[k+1],rgb[k+2],2.4];
        }
        const buf=i<BODY_COUNT?this.bodyFormations![id]:this.sparkleFormations![id];
        const k=3*(i<BODY_COUNT?i:i-BODY_COUNT);
        return [buf.pos[k],buf.pos[k+1],buf.pos[k+2],buf.col[k],buf.col[k+1],buf.col[k+2],i<BODY_COUNT?2.8:1.85];
      };
      for(let i=0;i<count;i++){
        const j=ids[i],birth=births[i];
        if(this.paperTime<birth)continue;
        const k=smooth(this.paperTime,birth,.82+.18*seed(j));
        const v=lookup(stage,i,j);
        if(arc<1&&stage!==this.previous){
          const old=lookup(this.previous,i,j);
          const m=smooth(arc,.28*seed(j+37),.7+.3*seed(j+53));
          for(let n=0;n<7;n++)v[n]=old[n]+(v[n]-old[n])*m;
          const spin=Math.sin(m*Math.PI)*1.73,x=v[0];
          v[0]=x*Math.cos(spin)-v[1]*Math.sin(spin);
          v[1]=x*Math.sin(spin)+v[1]*Math.cos(spin);
        }
        const [x,y,z,r,g,b,sz]=v;
        const depth=H*1.2071/Math.max(2,cam-(z*ca-x*sa));
        let px=cx+(x*ca+z*sa)*depth,py=cy-y*depth;
        if(k<1){
          const rect=this.paperRect;
          px=k*px+(1-k)*W*.5*(1+rect.x+rect.z*(sources[4*j]-.5));
          py=k*py+(1-k)*H*.5*(1-rect.y-rect.w*(sources[4*j+1]-.5))-.14*H*Math.sin(k*Math.PI);
        }
        ctx.globalAlpha=(.68+.19*Math.sin(i*35+t*2))*(.2+.8*k);
        ctx.fillStyle=k<.36?'#ffcc78':color(r,g,b);
        ctx.fillRect(px,py,sz,sz);
      }
      ctx.globalAlpha=1;
    };
    this.rafId=requestAnimationFrame(draw);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);

    this.ornamentSprites.forEach(({ group }) => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Sprite) {
          obj.material.map?.dispose();
          obj.material.dispose();
        } else if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
    });
    this.ornamentSprites.clear();

    this.lights?.geometry.dispose();
    this.lights?.material.dispose();
    this.clouds?.geometry.dispose();
    this.clouds?.material.dispose();
    this.glowTex?.dispose();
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
    this.lifetime.abort();
    this.orbit?.geometry.dispose()
    this.orbit?.material.dispose()
    this.portrait?.geometry.dispose();
    this.portrait?.material.dispose();
    this.bgPoints?.geometry.dispose();
    (this.bgPoints?.material as THREE.Material | undefined)?.dispose();

    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
    this.container.innerHTML = '';
  }
}
