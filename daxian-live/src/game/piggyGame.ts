import { PIGGY_DECOYS } from './content';

export interface PiggyGameOutcome {
  round: 1 | 2;
  targetName: '小红猪' | '柠檬猪';
  misses: number;
  avoidedFiveInARow: boolean;
  found: boolean;
}

/**
 * Interactive 6-Box "每日猜猪" Live Altar Overlay.
 * Locks the winning piggy box BEFORE the player clicks (zero rigging!),
 * celebrates the legendary "六选一精准避开小红猪五连绝世" comedy moment,
 * and follows up with a Bonus 柠檬猪 comeback round!
 */
export class PiggyGameOverlay {
  private root: HTMLElement;
  private round: 1 | 2 = 1;
  private winningIndex = 0;
  private opened = new Set<number>();
  private misses = 0;
  private finishedRound = false;
  private decoyOrder: typeof PIGGY_DECOYS = [];

  public onBoxOpened?: (info: {
    hit: boolean;
    decoyName?: string;
    misses: number;
    targetName: '小红猪' | '柠檬猪';
    avoidedFive: boolean;
  }) => void;
  public onComplete?: (outcome: PiggyGameOutcome) => void;
  public onClose?: () => void;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'piggy-overlay';
    container.appendChild(this.root);
    this.setupRound(1);
  }

  private setupRound(round: 1 | 2): void {
    this.round = round;
    this.opened.clear();
    this.misses = 0;
    this.finishedRound = false;
    const total = round === 1 ? 6 : 4;
    // Strictly lock target index BEFORE player interaction!
    this.winningIndex = Math.floor(Math.random() * total);
    this.decoyOrder = [...PIGGY_DECOYS].sort(() => Math.random() - 0.5);
    this.render();
  }

  private render(): void {
    const total = this.round === 1 ? 6 : 4;
    const targetName = this.round === 1 ? '小红猪' : '柠檬猪';
    const targetImg = this.round === 1 ? './assets/prop_piggy_red.png' : './assets/prop_piggy_lemon.png';

    let decoyCursor = 0;
    const cardsHtml = Array.from({ length: total }, (_, idx) => {
      const isOpen = this.opened.has(idx);
      const isWinner = idx === this.winningIndex;
      const decoy = !isWinner ? this.decoyOrder[decoyCursor++ % this.decoyOrder.length] : null;
      const boxNo = idx + 1;

      if (!isOpen) {
        return `
          <button type="button" class="piggy-box closed" data-idx="${idx}">
            <span class="piggy-box-lid">🎁</span>
            <span class="piggy-box-num">${boxNo}号盲盒</span>
          </button>
        `;
      }

      if (isWinner) {
        return `
          <div class="piggy-box opened winner">
            <img src="${targetImg}" alt="${targetName}" class="piggy-sprite" />
            <span class="piggy-box-name">${targetName}！</span>
          </div>
        `;
      }

      return `
        <div class="piggy-box opened decoy">
          <span class="piggy-decoy-icon">${decoy?.icon || '🐷'}</span>
          <span class="piggy-box-name">${decoy?.name || '路人猪'}</span>
        </div>
      `;
    }).join('');

    const subtitle =
      this.round === 1
        ? '位置已提前锁定！六选一揪出【小红猪】（连错5次触发神秘成就）'
        : '加赛彩蛋局！四选一揪出【柠檬猪】，大仙能否一发入魂？';

    this.root.innerHTML = `
      <div class="piggy-panel">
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
          <span class="piggy-status">已翻开 ${this.opened.size}/${total} · 避开次数 ${this.misses}</span>
          ${
            this.finishedRound && this.round === 1
              ? '<button type="button" class="btn-gold small" data-action="next">🍋 再开一局：猜柠檬猪！</button>'
              : this.finishedRound
              ? '<button type="button" class="btn-gold small" data-action="done">收摊回直播间</button>'
              : '<span class="piggy-lock-tag">🔒 天机已锁 · 绝不改盒</span>'
          }
        </div>
      </div>
    `;

    this.root.querySelectorAll('.piggy-box.closed').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.finishedRound) return;
        const idx = Number((btn as HTMLElement).dataset.idx);
        this.openBox(idx);
      });
    });

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.destroy();
      this.onClose?.();
    });
    this.root.querySelector('[data-action="next"]')?.addEventListener('click', () => {
      this.setupRound(2);
    });
    this.root.querySelector('[data-action="done"]')?.addEventListener('click', () => {
      this.destroy();
      this.onClose?.();
    });
  }

  private openBox(idx: number): void {
    if (this.opened.has(idx)) return;
    this.opened.add(idx);
    const targetName = this.round === 1 ? '小红猪' : '柠檬猪';
    const isHit = idx === this.winningIndex;

    if (isHit) {
      this.finishedRound = true;
      const avoidedFive = this.round === 1 && this.misses === 5;
      this.render();
      this.onBoxOpened?.({
        hit: true,
        misses: this.misses,
        targetName,
        avoidedFive,
      });
      this.onComplete?.({
        round: this.round,
        targetName,
        misses: this.misses,
        avoidedFiveInARow: avoidedFive,
        found: true,
      });
    } else {
      this.misses++;
      const total = this.round === 1 ? 6 : 4;
      const decoy = this.decoyOrder[(this.misses - 1) % this.decoyOrder.length];
      // Legendary moment: 5 misses out of 6 in Round 1 leaves ONLY the Red Piggy! Auto-reveal with fanfare!
      const avoidedFive = this.round === 1 && this.misses === 5;
      if (avoidedFive) {
        this.opened.add(this.winningIndex);
        this.finishedRound = true;
      } else if (this.opened.size === total - 1 && this.round === 2) {
        // Let player click the final lemon piggy box themselves or stay interactive
      }
      this.render();
      this.onBoxOpened?.({
        hit: false,
        decoyName: decoy.name,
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
  }

  public destroy(): void {
    this.root.remove();
  }
}
