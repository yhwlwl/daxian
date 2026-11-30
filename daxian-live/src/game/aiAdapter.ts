import { ActiveCallerState } from '../types';

/**
 * Optional Pluggable Virtual Caller AI Adapter Architecture.
 *
 * SAFETY & PRODUCT BOUNDARIES:
 * 1. NEVER stores or requires API keys on the client; defaults cleanly to 100% offline local play.
 * 2. ONLY permitted for purely fictional virtual callers (NEVER simulates Tan Daoyou / real people).
 * 3. NEVER mutates or overrides pre-locked game secrets/outcomes.
 */
export interface VirtualCallerAIRequest {
  callerId: ActiveCallerState['id'];
  callerName: string;
  playerMessage: string;
  turnCount: number;
  lockedSummaryHint: string; // Non-spoiling mood/context only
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
  req: VirtualCallerAIRequest
): Promise<string | null> {
  // Hard boundary: never use generative AI for Tan Daoyou (producer persona)
  if (DISALLOWED_FOR_AI.has(req.callerId)) return null;
  if (!activeAdapter.isEnabled()) return null;
  try {
    return await activeAdapter.generateReply(req);
  } catch {
    return null;
  }
}
