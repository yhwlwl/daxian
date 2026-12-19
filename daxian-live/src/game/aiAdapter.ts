import {
  ActiveCallerState,
  BickerCulpritCanon,
  CallerMood,
  FishColorCanon,
  FishFacingCanon,
  FishPostureCanon,
  SkepticItemCanon,
  TanActivityCanon,
  TanFacingCanon,
} from '../types';
import { UtteranceIntent } from './nlp';

/**
 * Cloudflare Pages Functions (/api/chat) Client Adapter with Strict Local Fallback.
 *
 * SAFETY & PRODUCT BOUNDARIES:
 * 1. NEVER stores API keys on the client; calls same-origin /api/chat proxy.
 * 2. NEVER uses AI to simulate Tan Daoyou or any real person, nor fabricates shared memories.
 * 3. NEVER mutates pre-locked game secrets/outcomes.
 * 4. Enforces 5.5s hard timeout and instantaneously caches unconfigured/offline state so
 *    local development & offline play experience ZERO latency penalty.
 */

export interface VirtualCallerAIRequest {
  mode?: 'parse_only' | 'parse_and_reply';
  callerId: ActiveCallerState['id'];
  callerName: string;
  playerMessage: string;
  turnCount: number;
  lockedSummaryHint: string;
  workingGuessSummary?: string;
  discoveredClues?: string[];
  probesLeft?: number;
  resolved?: boolean;
  history?: string[];
}

export interface LLMStructuredAssist {
  intent?: UtteranceIntent;
  guesses?: {
    posture?: FishPostureCanon | null;
    facing?: FishFacingCanon | TanFacingCanon | null;
    color?: FishColorCanon | null;
    activity?: TanActivityCanon | null;
    item?: SkepticItemCanon | null;
    freeItemText?: string | null;
    culprit?: BickerCulpritCanon | null;
  };
  reply?: string | null;
  mood?: CallerMood;
}

export interface VirtualCallerAIAdapter {
  isEnabled(): boolean;
  generateReply(req: VirtualCallerAIRequest): Promise<string | null>;
  assistTurn?(req: VirtualCallerAIRequest): Promise<LLMStructuredAssist | null>;
}

const DISALLOWED_FOR_AI_REPLY: Set<ActiveCallerState['id']> = new Set([
  'tandaoyou',
  'tan_blind_test',
  'tan_piggy_duel',
]);

// Works both at the Pages root and in a password-protected subpath preview.
function chatEndpoint(): string {
  return typeof document === 'undefined' ? '/api/chat' : new URL('./api/chat', document.baseURI).pathname;
}

/**
 * Runtime AI toggle: strictly OFF by default so all normal gameplay, NLP, danmaku,
 * and caller banter run 100% locally with zero `/api/chat` network calls.
 * Preserved intact as future reserve and testable via setRuntimeAIEnabled(true) / registerOptionalCallerAI().
 */
let runtimeAIEnabled = false;

export function isRuntimeAIEnabled(): boolean {
  return runtimeAIEnabled;
}

export function setRuntimeAIEnabled(enabled: boolean): void {
  runtimeAIEnabled = enabled;
}

class CloudflareProxyAIAdapter implements VirtualCallerAIAdapter {
  private disabledForSession = false;
  private retryAfter = 0;
  private sessionId = '';

  private getSessionId(): string {
    if (!this.sessionId) {
      try {
        this.sessionId = sessionStorage.getItem('daxian-ai-session') || '';
      } catch { /* private browsing / storage blocked */ }
      if (!/^[a-f0-9-]{36}$/i.test(this.sessionId)) {
        this.sessionId = crypto.randomUUID();
        try { sessionStorage.setItem('daxian-ai-session', this.sessionId); } catch { /* in-memory fallback */ }
      }
    }
    return this.sessionId;
  }

  private markFailure(reason = ''): void {
    if (reason === 'unconfigured') this.disabledForSession = true;
    else this.retryAfter = Date.now() + (reason === 'upstream_403' || reason === 'upstream_401' ? 120000 : 30000);
  }

  public isEnabled(): boolean {
    return runtimeAIEnabled && !this.disabledForSession && Date.now() >= this.retryAfter;
  }

  public async assistTurn(req: VirtualCallerAIRequest): Promise<LLMStructuredAssist | null> {
    if (!this.isEnabled()) return null;

    const isTanCaller = DISALLOWED_FOR_AI_REPLY.has(req.callerId);
    const mode = isTanCaller ? 'parse_only' : req.mode || 'parse_and_reply';

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);

    try {
      const res = await fetch(chatEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          sessionId: this.getSessionId(),
          callerId: req.callerId,
          callerName: req.callerName,
          scenarioHint: req.lockedSummaryHint,
          playerMessage: req.playerMessage,
          workingGuessSummary: req.workingGuessSummary || '',
          discoveredClues: req.discoveredClues || [],
          probesLeft: req.probesLeft,
          resolved: req.resolved,
          history: req.history?.slice(-6),
        }),
        signal: controller.signal,
      });

      if (res.status === 404 || res.status === 405) {
        // Local Vite dev server without Pages Functions — disable silently for this session
        this.disabledForSession = true;
        return null;
      }
      if (!res.ok) { this.markFailure(); return null; }

      const payload = (await res.json()) as {
        ok?: boolean;
        reason?: string;
        data?: LLMStructuredAssist;
      };
      if (!payload.ok) {
        this.markFailure(payload.reason);
        return null;
      }
      const data = payload.data || null;
      if (data && isTanCaller) {
        data.reply = null; // Double-enforce zero AI dialogue for Tan Daoyou
      }
      return data;
    } catch {
      this.markFailure();
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }

  public async generateReply(req: VirtualCallerAIRequest): Promise<string | null> {
    if (DISALLOWED_FOR_AI_REPLY.has(req.callerId)) return null;
    const assisted = await this.assistTurn({ ...req, mode: 'parse_and_reply' });
    return assisted?.reply?.trim() ? assisted.reply.trim().slice(0, 68) : null;
  }

  public async generateAmbientDanmaku(
    roomContext: string,
    playerMessage = '',
    history: string[] = []
  ): Promise<string[] | null> {
    if (!this.isEnabled()) return null;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(chatEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'ambient_danmaku',
          sessionId: this.getSessionId(),
          roomContext,
          playerMessage,
          history: history.slice(-6),
        }),
        signal: controller.signal,
      });
      if (res.status === 404 || res.status === 405) {
        this.disabledForSession = true;
        return null;
      }
      if (!res.ok) { this.markFailure(); return null; }
      const payload = (await res.json()) as {
        ok?: boolean;
        reason?: string;
        data?: { lines?: string[] };
      };
      if (!payload.ok) {
        this.markFailure(payload.reason);
        return null;
      }
      return Array.isArray(payload.data?.lines) && payload.data!.lines.length > 0
        ? payload.data!.lines
        : null;
    } catch {
      this.markFailure();
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }
}

let activeAdapter: VirtualCallerAIAdapter & {
  generateAmbientDanmaku?: (roomContext: string, playerMessage?: string, history?: string[]) => Promise<string[] | null>;
} = new CloudflareProxyAIAdapter();

export function registerOptionalCallerAI(adapter: VirtualCallerAIAdapter): void {
  activeAdapter = adapter;
}

export async function tryOptionalStructuredAssist(
  req: VirtualCallerAIRequest
): Promise<LLMStructuredAssist | null> {
  if (!activeAdapter.isEnabled() || !activeAdapter.assistTurn) return null;
  return activeAdapter.assistTurn(req);
}

export async function tryOptionalAmbientDanmaku(
  roomContext: string,
  playerMessage = '',
  history: string[] = []
): Promise<string[] | null> {
  if (!activeAdapter.isEnabled() || !activeAdapter.generateAmbientDanmaku) return null;
  return activeAdapter.generateAmbientDanmaku(roomContext, playerMessage, history);
}

export async function tryOptionalVirtualCallerReply(
  req: VirtualCallerAIRequest,
  timeoutMs = 5500
): Promise<string | null> {
  // Hard boundary: NEVER use generative AI for Tan Daoyou or real people!
  if (DISALLOWED_FOR_AI_REPLY.has(req.callerId)) return null;
  if (!activeAdapter.isEnabled()) return null;

  try {
    const timer = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), timeoutMs);
    });
    const reply = await Promise.race([activeAdapter.generateReply(req), timer]);
    return typeof reply === 'string' && reply.trim().length > 0 ? reply.trim().slice(0, 68) : null;
  } catch {
    return null;
  }
}
