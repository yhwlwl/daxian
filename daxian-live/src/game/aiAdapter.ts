import { ActiveCallerState } from '../types';

/**
 * Optional Pluggable Virtual Caller AI Adapter Architecture.
 *
 * SAFETY & PRODUCT BOUNDARIES:
 * 1. NEVER stores or requires API keys on the client; defaults cleanly to 100% offline local play.
 * 2. ONLY permitted for purely fictional virtual callers (NEVER simulates Tan Daoyou / real people).
 * 3. NEVER mutates or overrides pre-locked game secrets/outcomes.
 * 4. Enforces strict timeout & offline fallback on network errors.
 */
export interface VirtualCallerAIRequest {
  callerId: ActiveCallerState['id'];
  callerName: string;
  playerMessage: string;
  turnCount: number;
  lockedSummaryHint: string; // Non-spoiling mood/context only
  discoveredClues?: string[];
}

export interface VirtualCallerAIAdapter {
  isEnabled(): boolean;
  generateReply(req: VirtualCallerAIRequest): Promise<string | null>;
}

const DISALLOWED_FOR_AI: Set<ActiveCallerState['id']> = new Set([
  'tandaoyou',
  'tan_blind_test',
  'tan_piggy_duel',
]);

class OfflineDefaultAIAdapter implements VirtualCallerAIAdapter {
  public isEnabled(): boolean {
    return false;
  }
  public async generateReply(): Promise<string | null> {
    return null;
  }
}

let activeAdapter: VirtualCallerAIAdapter = new OfflineDefaultAIAdapter();

export function registerOptionalCallerAI(adapter: VirtualCallerAIAdapter): void {
  activeAdapter = adapter;
}

export async function tryOptionalVirtualCallerReply(
  req: VirtualCallerAIRequest,
  timeoutMs = 2200
): Promise<string | null> {
  // Hard boundary: never use generative AI for Tan Daoyou (scripted producer persona)
  if (DISALLOWED_FOR_AI.has(req.callerId)) return null;
  if (!activeAdapter.isEnabled()) return null;

  try {
    const timer = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), timeoutMs);
    });
    const reply = await Promise.race([activeAdapter.generateReply(req), timer]);
    return typeof reply === 'string' && reply.trim().length > 0 ? reply.trim().slice(0, 140) : null;
  } catch {
    return null;
  }
}
