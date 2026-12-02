import { ActivePiggyState, PiggyBoxSlot } from '../types';
import { PIGGY_DECOYS } from './content';

export interface PiggyGameOutcome {
  round: 1 | 2;
  targetName: '小红猪' | '柠檬猪';
  misses: number;
  avoidedFiveInARow: boolean;
  found: boolean;
}

/**
 * Interactive 6-Box / 4-Box "每日猜猪" Live Altar Overlay (V2.0).
 *
 * Guarantees:
 * - Single source of truth: every box's target/decoy identity is locked BEFORE interaction
 *   and shared identically between UI cards, Daxian's line, Tan's commentary, and persisted saves.
 * - Mobile touch click-through immunity: arming guard prevents the opening tap from
 *   synthesizing a ghost click onto Box #6 or any button inside the newly mounted overlay.
 * - Full mid-round save/restore support.
 */
export class PiggyGameOverlay {
  private root: HTMLElement;
  private round: 1 | 2 = 1;
  private slots: PiggyBoxSlot[] = [];
  private misses = 0;
  private finishedRound = false;
  private avoidedFive = false;
  private armedAt = 0;
  private destroyed = false;

  public onBoxOpened?: (info: {
    boxIndex: number;
    hit: boolean;
    decoyName?: string;
    decoyIcon?: string;
    decoyLine?: string;
    misses: number;
    targetName: '小红猪' | '柠檬猪';
    avoidedFive: boolean;
  }) => void;
  public onComplete?: (outcome: PiggyGameOutcome) => void;
  public onStateChange?: (state: ActivePiggyState | null) => void;
  public onClose?: () => void;

  constructor(container: HTMLElement, restored?: ActivePiggyState | null) {
    this.root = document.createElement('div');
    this.root.className = 'piggy-overlay';
    // Guard against mobile ghost-clicks synthesized from the canvas tap that opened this panel
    this.armedAt = performance.now() + 380;

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() < this.armedAt) {
        e.preventDefault();
      }
    });

    container.appendChild(this.root);

    if (restored && restored.slots.length > 0) {
      this.round = restored.round;
      this.slots = structuredClone(restored.slots);
      this.misses = restored.misses;
      this.finishedRound = restored.finishedRound;
      this.avoidedFive = restored.avoidedFive;
      this.render();
    } else {
      this.setupRound(1);
    }
  }

  public exportState(): ActivePiggyState | null {
    if (this.destroyed) return null;
    return {
      active: true,
      round: this.round,
      targetName: this.round === 1 ? '小红猪' : '柠檬猪',
      slots: structuredClone(this.slots),
      misses: this.misses,
      finishedRound: this.finishedRound,
      avoidedFive: this.avoidedFive,
    };
  }

  private setupRound(round: 1 | 2): void {
    this.round = round;
    this.misses = 0;
    this.finishedRound = false;
    this.avoidedFive = false;

    const total = round === 1 ? 6 : 4;
    const targetName = round === 1 ? '小红猪' : '柠檬猪';
    const winningIndex = Math.floor(Math.random() * total);

    // Fisher-Yates shuffle decoys once and lock into fixed slot array
    const decoys = [...PIGGY_DECOYS];
    for (let i = decoys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [decoys[i], decoys[j]] = [decoys[j], decoys[i]];
    }

    let decoyCursor = 0;
    this.slots = Array.from({ length: total }, (_, idx) => {
      if (idx === winningIndex) {
        return {
          index: idx,
          isTarget: true,
          name: targetName,
          icon: round === 1 ? '🐷' : '🍋🐷',
          line: `居然藏在 ${idx + 1} 号盲盒里！`,
          opened: false,
        };
      }
      const d = decoys[decoyCursor++ % decoys.length];
      return {
        index: idx,
        isTarget: false,
        name: d.name,
        icon: d.icon,
        line: d.line,
        opened: false,
      };
    });

    this.render();
    this.onStateChange?.(this.exportState());
  }

  private render(): void {
    const total = this.slots.length;
    const targetName = this.round === 1 ? '小红猪' : '柠檬猪';
    const targetImg =
      this.round === 1 ? './assets/prop_piggy_red.png' : './assets/prop_piggy_lemon.png';

    const openedCount = this.slots.filter((s) => s.opened).length;

    const cardsHtml = this.slots
      .map((slot) => {
        const boxNo = slot.index + 1;
        if (!slot.opened) {
          return `
            <button type="button" class="piggy-box closed" data-idx="${slot.index}">
              <span class="piggy-box-lid">🎁</span>
              <span class="piggy-box-num">${boxNo}号盲盒</span>
            </button>
          `;
        }

        if (slot.isTarget) {
          return `
            <div class="piggy-box opened winner">
              <img src="${targetImg}" alt="${slot.name}" class="piggy-sprite" />
              <span class="piggy-box-name">${boxNo}号·${slot.name}！</span>
            </div>
          `;
        }

        return `
          <div class="piggy-box opened decoy">
            <span class="piggy-decoy-icon">${slot.icon}</span>
            <span class="piggy-box-name">${slot.name}</span>
          </div>
        `;
      })
      .join('');

    const subtitle =
      this.round === 1
        ? '六只盲盒位置已开局锁死！凭直觉揪出【小红猪】吧！'
        : '加赛局！四只盲盒已锁死，凭直觉揪出【柠檬猪】！';

    this.root.innerHTML = `
      <div class="piggy-panel" role="dialog" aria-label="每日猜猪盲盒">
        <div class="piggy-head">
          <div>
            <div class="piggy-title">🐷 每日猜猪 · 第${this.round}轮【找${targetName}】</div>
            <div class="piggy-sub">${subtitle}</div>
          </div>
          <button type="button" class="icon-close-btn" data-action="close" aria-label="收起">✕</button>
        </div>
        <div class="piggy-grid ${total === 4 ? 'cols-4' : 'cols-3'}">
          ${cardsHtml}
        </div>
        <div class="piggy-foot">
          <span class="piggy-status">已翻开 ${openedCount}/${total} · 避开 ${this.misses} 次</span>
          ${
            this.finishedRound && this.round === 1
              ? '<button type="button" class="btn-gold small" data-action="next">🍋 再战：找柠檬猪！</button>'
              : this.finishedRound
              ? '<button type="button" class="btn-gold small" data-action="done">收摊回直播间</button>'
              : '<span class="piggy-lock-tag">🔒 盒位已锁 · 收起可续玩</span>'
          }
        </div>
      </div>
    `;

    this.root.querySelectorAll('.piggy-box.closed').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() < this.armedAt || this.finishedRound) return;
        const idx = Number((btn as HTMLElement).dataset.idx);
        this.openBox(idx);
      });
    });

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() < this.armedAt) return;
      this.closeCleanly(false);
    });
    this.root.querySelector('[data-action="next"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.armedAt = performance.now() + 140;
      this.setupRound(2);
    });
    this.root.querySelector('[data-action="done"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeCleanly(true);
    });
  }

  private openBox(idx: number): void {
    const slot = this.slots[idx];
    if (!slot || slot.opened || this.finishedRound) return;

    slot.opened = true;
    const targetName = this.round === 1 ? '小红猪' : '柠檬猪';

    if (slot.isTarget) {
      this.finishedRound = true;
      this.avoidedFive = this.round === 1 && this.misses === 5;
      this.render();
      this.onStateChange?.(this.exportState());
      this.onBoxOpened?.({
        boxIndex: idx,
        hit: true,
        misses: this.misses,
        targetName,
        avoidedFive: this.avoidedFive,
      });
      this.onComplete?.({
        round: this.round,
        targetName,
        misses: this.misses,
        avoidedFiveInARow: this.avoidedFive,
        found: true,
      });
      return;
    }

    this.misses++;
    const avoidedFive = this.round === 1 && this.misses === 5;
    if (avoidedFive) {
      this.avoidedFive = true;
      const targetSlot = this.slots.find((s) => s.isTarget);
      if (targetSlot) targetSlot.opened = true;
      this.finishedRound = true;
    }

    this.render();
    this.onStateChange?.(this.exportState());
    // Emit the EXACT locked slot decoy name, icon, and line — 100% consistent with the card!
    this.onBoxOpened?.({
      boxIndex: idx,
      hit: false,
      decoyName: slot.name,
      decoyIcon: slot.icon,
      decoyLine: slot.line,
      misses: this.misses,
      targetName,
      avoidedFive,
    });

    if (avoidedFive) {
      this.onComplete?.({
        round: 1,
        targetName: '小红猪',
        misses: 5,
        avoidedFiveInARow: true,
        found: true,
      });
    }
  }

  private closeCleanly(completedAll: boolean): void {
    const snapshot = this.exportState();
    const shouldPreserve =
      !completedAll &&
      snapshot !== null &&
      !(snapshot.round === 2 && snapshot.finishedRound);
    this.destroy();
    if (shouldPreserve && snapshot) {
      this.onStateChange?.({ ...snapshot, active: false });
    } else {
      this.onStateChange?.(null);
    }
    this.onClose?.();
  }

  public destroy(): void {
    this.destroyed = true;
    this.root.remove();
  }
}
