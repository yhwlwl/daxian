import { ActivePiggyState, PiggyBoxSlot } from '../types';
import { PIGGY_DECOYS } from './content';

export interface PiggyGameOutcome {
  round: 1 | 2;
  targetName: '小红猪' | '柠檬猪';
  misses: number;
  avoidedFiveInARow: boolean;
  found: boolean;
}

export interface ReversePiggyOutcome {
  target: '小红猪' | '柠檬猪';
  hiddenIndex: number;
  tanTries: number;
  tanWon: boolean;
}

/**
 * Interactive 6-Box / 4-Box "每日猜猪" + "反向藏猪考谭道友" Live Altar Overlay (VNext).
 *
 * Guarantees:
 * - Single source of truth: every normal-mode box's target/decoy identity is locked BEFORE interaction
 *   and NEVER re-rolled when switching tabs between Normal and Reverse modes.
 * - Fair Reverse Piggy: Daxian picks the hiding box; Tan picks uniformly at random from remaining
 *   unopened boxes without peeking at reverseHiddenIndex (exact 50% fair odds: 3/6 for Red, 2/4 for Lemon).
 * - Mobile touch click-through immunity & full mid-round save/restore support.
 */
export class PiggyGameOverlay {
  private root: HTMLElement;
  private mode: 'normal' | 'reverse' = 'normal';
  private round: 1 | 2 = 1;
  private slots: PiggyBoxSlot[] = [];
  private misses = 0;
  private finishedRound = false;
  private avoidedFive = false;

  // Reverse Piggy state (Daxian hides, Tan guesses honestly box-by-box)
  private reverseTarget: '小红猪' | '柠檬猪' = '小红猪';
  private reverseHiddenIndex: number | null = null;
  private reverseTanTried: number[] = [];
  private reverseTanLine = '大仙，这回换你藏猪我来猜！挑个盒子藏好，我保证不偷看。';
  private reverseOutcome: 'tan_won' | 'daxian_won' | null = null;
  private reverseRoundCount = 0;
  private reverseThinking = false;
  private reverseTimer: number | null = null;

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
  public onReverseStep?: (info: {
    boxIndex: number;
    hit: boolean;
    tries: number;
    maxTries: number;
    target: '小红猪' | '柠檬猪';
    tanLine: string;
  }) => void;
  public onReverseComplete?: (outcome: ReversePiggyOutcome) => void;
  public onStateChange?: (state: ActivePiggyState | null) => void;
  public onClose?: () => void;

  constructor(
    container: HTMLElement,
    restored?: ActivePiggyState | null,
    initialMode?: 'normal' | 'reverse'
  ) {
    this.root = document.createElement('div');
    this.root.className = 'piggy-overlay';
    // Guard against mobile ghost-clicks synthesized from the canvas tap that opened this panel
    this.armedAt = performance.now() + 340;

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() < this.armedAt) {
        e.preventDefault();
      }
    });

    container.appendChild(this.root);

    if (restored && restored.slots.length > 0) {
      this.mode = initialMode || restored.mode || 'normal';
      this.round = restored.round;
      this.slots = structuredClone(restored.slots);
      this.misses = restored.misses;
      this.finishedRound = restored.finishedRound;
      this.avoidedFive = restored.avoidedFive;
      this.reverseHiddenIndex = restored.reverseHiddenIndex ?? null;
      this.reverseTanTried = Array.isArray(restored.reverseTanTried)
        ? [...restored.reverseTanTried]
        : [];
      this.reverseTanLine =
        restored.reverseTanLine || '大仙，这回换你藏猪我来猜！挑个盒子藏好，我保证不偷看。';
      this.reverseOutcome = restored.reverseOutcome ?? null;
      this.reverseRoundCount = restored.reverseRoundCount || 0;
      this.render();
      // If restored mid-reverse-guessing, resume Tan's next honest guess automatically
      if (
        this.mode === 'reverse' &&
        this.reverseHiddenIndex !== null &&
        this.reverseOutcome === null
      ) {
        this.scheduleTanNextGuess(700);
      }
    } else {
      this.mode = initialMode || 'normal';
      this.setupRound(1);
    }
  }

  public exportState(): ActivePiggyState | null {
    if (this.destroyed) return null;
    return {
      active: true,
      mode: this.mode,
      round: this.round,
      targetName: this.round === 1 ? '小红猪' : '柠檬猪',
      slots: structuredClone(this.slots),
      misses: this.misses,
      finishedRound: this.finishedRound,
      avoidedFive: this.avoidedFive,
      reverseHiddenIndex: this.reverseHiddenIndex,
      reverseTanTried: [...this.reverseTanTried],
      reverseTanLine: this.reverseTanLine,
      reverseOutcome: this.reverseOutcome,
      reverseRoundCount: this.reverseRoundCount,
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

  private resetReverseRound(target?: '小红猪' | '柠檬猪'): void {
    if (this.reverseTimer !== null) {
      clearTimeout(this.reverseTimer);
      this.reverseTimer = null;
    }
    if (target) this.reverseTarget = target;
    this.reverseHiddenIndex = null;
    this.reverseTanTried = [];
    this.reverseOutcome = null;
    this.reverseThinking = false;
    const maxTries = this.reverseTarget === '小红猪' ? 3 : 2;
    this.reverseTanLine = `我先把眼闭上——大仙挑个盒子把${this.reverseTarget}藏好，我只有 ${maxTries} 次机会来抓！`;
    this.render();
    this.onStateChange?.(this.exportState());
  }

  private render(): void {
    if (this.mode === 'reverse') {
      this.renderReverseMode();
    } else {
      this.renderNormalMode();
    }
  }

  private renderTabsHtml(): string {
    return `
      <div class="piggy-mode-tabs" role="tablist" aria-label="猜猪模式切换">
        <button type="button" role="tab" aria-selected="${this.mode === 'normal'}" class="piggy-mode-tab ${
      this.mode === 'normal' ? 'is-active' : ''
    }" data-piggy-tab="normal">🐷 大仙猜猪（主线）</button>
        <button type="button" role="tab" aria-selected="${this.mode === 'reverse'}" class="piggy-mode-tab ${
      this.mode === 'reverse' ? 'is-active' : ''
    }" data-piggy-tab="reverse">🎭 反向藏猪（考谭道友）</button>
      </div>
    `;
  }

  private bindTabEvents(): void {
    this.root.querySelectorAll('[data-piggy-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() < this.armedAt) return;
        const nextMode = (btn as HTMLElement).dataset.piggyTab as 'normal' | 'reverse';
        if (nextMode === this.mode) return;
        if (this.reverseTimer !== null) {
          clearTimeout(this.reverseTimer);
          this.reverseTimer = null;
          this.reverseThinking = false;
        }
        this.mode = nextMode;
        // Normal round boxes stay 100% locked — switching tabs NEVER re-rolls them!
        this.render();
        this.onStateChange?.(this.exportState());
        if (
          this.mode === 'reverse' &&
          this.reverseHiddenIndex !== null &&
          this.reverseOutcome === null
        ) {
          this.scheduleTanNextGuess(650);
        }
      });
    });
  }

  private renderNormalMode(): void {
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
            <button type="button" class="piggy-box closed piggy-box-card" data-idx="${slot.index}">
              <span class="piggy-box-ribbon">${boxNo}</span>
              <span class="piggy-box-num">${boxNo}号盲盒</span>
            </button>
          `;
        }

        if (slot.isTarget) {
          return `
            <div class="piggy-box opened winner piggy-box-card">
              <img src="${targetImg}" alt="${slot.name}" class="piggy-sprite" />
              <span class="piggy-box-name">${boxNo}号·${slot.name}！</span>
            </div>
          `;
        }

        return `
          <div class="piggy-box opened decoy piggy-box-card">
            <span class="piggy-decoy-icon">${slot.icon}</span>
            <span class="piggy-box-name">${slot.name}</span>
          </div>
        `;
      })
      .join('');

    const subtitle =
      this.round === 1
        ? '小红猪藏好了。大仙，猜它躲在哪一只？'
        : '第 2 轮加赛！这回换柠檬猪来躲。';

    this.root.innerHTML = `
      <div class="piggy-panel" role="dialog" aria-label="每日猜猪盲盒">
        <div class="piggy-head">
          <div>
            <div class="piggy-title">🐷 每日猜猪 · 第${this.round}轮【找${targetName}】</div>
            <div class="piggy-sub">${subtitle}</div>
          </div>
          <button type="button" class="icon-close-btn" data-action="close" aria-label="收起">✕</button>
        </div>
        ${this.renderTabsHtml()}
        <div class="piggy-grid ${total === 4 ? 'cols-4' : 'cols-3'}">
          ${cardsHtml}
        </div>
        <div class="piggy-foot">
          <span class="piggy-status">已翻开 ${openedCount}/${total} · 避开 ${this.misses} 次</span>
          ${
            this.finishedRound && this.round === 1
              ? '<button type="button" class="btn-gold small" data-action="next">🍋 第2轮：找柠檬猪！</button>'
              : this.finishedRound
              ? '<div style="display:flex;gap:6px"><button type="button" class="btn-ghost small" data-action="to-reverse">🎭 反向考他</button><button type="button" class="btn-gold small" data-action="done">收摊回直播间</button></div>'
              : '<span class="piggy-lock-tag">收起来也能接着猜</span>'
          }
        </div>
      </div>
    `;

    this.bindTabEvents();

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
    this.root.querySelector('[data-action="to-reverse"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.mode = 'reverse';
      this.resetReverseRound('小红猪');
    });
    this.root.querySelector('[data-action="done"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeCleanly(true);
    });
  }

  private renderReverseMode(): void {
    const total = this.reverseTarget === '小红猪' ? 6 : 4;
    const maxTries = this.reverseTarget === '小红猪' ? 3 : 2;
    const targetImg =
      this.reverseTarget === '小红猪'
        ? './assets/prop_piggy_red.png'
        : './assets/prop_piggy_lemon.png';
    const isHidingPhase = this.reverseHiddenIndex === null;

    const cardsHtml = Array.from({ length: total }, (_, idx) => {
      const boxNo = idx + 1;
      const isHiddenHere = this.reverseHiddenIndex === idx;
      const wasTried = this.reverseTanTried.includes(idx);

      if (isHidingPhase) {
        return `
          <button type="button" class="piggy-box closed piggy-box-card" data-hide-idx="${idx}">
            <span class="piggy-box-ribbon">${boxNo}</span>
            <span class="piggy-box-num">藏进 ${boxNo} 号</span>
          </button>
        `;
      }

      if (wasTried && isHiddenHere) {
        return `
          <div class="piggy-box opened winner piggy-box-card">
            <img src="${targetImg}" alt="${this.reverseTarget}" class="piggy-sprite" />
            <span class="piggy-box-name">${boxNo}号·被抓到了！</span>
          </div>
        `;
      }

      if (wasTried) {
        const decoy = PIGGY_DECOYS[idx % PIGGY_DECOYS.length];
        return `
          <div class="piggy-box opened decoy piggy-box-card is-tan-tried">
            <span class="piggy-decoy-icon">${decoy.icon}</span>
            <span class="piggy-box-name">空盒 · ${decoy.name}</span>
          </div>
        `;
      }

      if (this.reverseOutcome === 'daxian_won' && isHiddenHere) {
        return `
          <div class="piggy-box opened winner piggy-box-card is-hidden-target">
            <img src="${targetImg}" alt="${this.reverseTarget}" class="piggy-sprite" />
            <span class="piggy-box-name">${boxNo}号·藏得太稳！</span>
          </div>
        `;
      }

      return `
        <div class="piggy-box closed piggy-box-card ${isHiddenHere ? 'is-hidden-target' : ''}">
          <span class="piggy-box-ribbon">${isHiddenHere ? '🐷' : boxNo}</span>
          <span class="piggy-box-num">${isHiddenHere ? `${boxNo}号（已藏）` : `${boxNo}号盲盒`}</span>
        </div>
      `;
    }).join('');

    const statusText = isHidingPhase
      ? `点选 1 个盲盒藏好${this.reverseTarget}`
      : this.reverseOutcome === 'tan_won'
      ? `谭道友第 ${this.reverseTanTried.length} 盒抓到啦！`
      : this.reverseOutcome === 'daxian_won'
      ? `谭道友 ${maxTries} 次全空，大仙完胜！`
      : `谭道友猜盒中 (${this.reverseTanTried.length}/${maxTries})…`;

    this.root.innerHTML = `
      <div class="piggy-panel" role="dialog" aria-label="反向藏猪考谭道友">
        <div class="piggy-head">
          <div>
            <div class="piggy-title">🎭 反向猜猪 · 藏【${this.reverseTarget}】考谭道友</div>
            <div class="piggy-sub">大仙亲手藏盒，谭道友真随机逐盒盲开（不偷看）</div>
          </div>
          <button type="button" class="icon-close-btn" data-action="close" aria-label="收起">✕</button>
        </div>
        ${this.renderTabsHtml()}
        <div class="piggy-tan-bubble"><b>谭道友：</b>${this.reverseTanLine}</div>
        <div class="piggy-grid ${total === 4 ? 'cols-4' : 'cols-3'}">
          ${cardsHtml}
        </div>
        <div class="piggy-foot">
          <span class="piggy-status">${statusText}</span>
          <div style="display:flex;gap:6px;align-items:center">
            ${
              isHidingPhase
                ? `<button type="button" class="btn-ghost small" data-rev-toggle-target="1">换藏${
                    this.reverseTarget === '小红猪' ? '柠檬猪(4盒)' : '小红猪(6盒)'
                  }</button>`
                : this.reverseOutcome
                ? '<button type="button" class="btn-gold small" data-rev-rematch="1">🔁 再考他一局</button>'
                : '<span class="piggy-lock-tag">他正在纠结…</span>'
            }
          </div>
        </div>
      </div>
    `;

    this.bindTabEvents();

    this.root.querySelectorAll('[data-hide-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() < this.armedAt || this.reverseHiddenIndex !== null) return;
        const idx = Number((btn as HTMLElement).dataset.hideIdx);
        this.hidePiggyAt(idx);
      });
    });

    this.root.querySelector('[data-rev-toggle-target]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.resetReverseRound(this.reverseTarget === '小红猪' ? '柠檬猪' : '小红猪');
    });

    this.root.querySelector('[data-rev-rematch]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.resetReverseRound(this.reverseTarget);
    });

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() < this.armedAt) return;
      this.closeCleanly(false);
    });
  }

  private hidePiggyAt(idx: number): void {
    this.reverseHiddenIndex = idx;
    this.reverseTanTried = [];
    this.reverseOutcome = null;
    this.reverseTanLine = '藏好了是吧？让我瞅瞅大仙的微表情……嗯，先试探一盒！';
    this.render();
    this.onStateChange?.(this.exportState());
    this.scheduleTanNextGuess(760);
  }

  private scheduleTanNextGuess(delayMs: number): void {
    if (this.destroyed || this.reverseHiddenIndex === null || this.reverseOutcome !== null) return;
    if (this.reverseThinking) return;
    this.reverseThinking = true;

    this.reverseTimer = window.setTimeout(() => {
      this.reverseTimer = null;
      this.reverseThinking = false;
      if (this.destroyed || this.mode !== 'reverse') return;
      this.executeHonestTanGuessStep();
    }, delayMs);
  }

  /**
   * 100% honest local selection: picks uniformly at random from remaining unopened box indices
   * without peeking at this.reverseHiddenIndex!
   */
  private executeHonestTanGuessStep(): void {
    if (this.reverseHiddenIndex === null || this.reverseOutcome !== null) return;
    const total = this.reverseTarget === '小红猪' ? 6 : 4;
    const maxTries = this.reverseTarget === '小红猪' ? 3 : 2;
    const remaining: number[] = [];
    for (let i = 0; i < total; i++) {
      if (!this.reverseTanTried.includes(i)) remaining.push(i);
    }
    if (remaining.length === 0) return;

    const picked = remaining[Math.floor(Math.random() * remaining.length)];
    this.reverseTanTried.push(picked);
    const tries = this.reverseTanTried.length;
    const hit = picked === this.reverseHiddenIndex;
    const boxNo = picked + 1;

    if (hit) {
      this.reverseOutcome = 'tan_won';
      this.reverseRoundCount++;
      this.reverseTanLine =
        tries === 1
          ? `一发入魂！${boxNo}号盒里就是${this.reverseTarget}！哈哈大仙你嘴角刚才抽了一下暴露啦！`
          : `第 ${tries} 盒抓到！${boxNo}号盒就是${this.reverseTarget}，我就说直觉比瞎蒙稳吧！`;
      this.render();
      this.onStateChange?.(this.exportState());
      this.onReverseStep?.({
        boxIndex: picked,
        hit: true,
        tries,
        maxTries,
        target: this.reverseTarget,
        tanLine: this.reverseTanLine,
      });
      this.onReverseComplete?.({
        target: this.reverseTarget,
        hiddenIndex: this.reverseHiddenIndex,
        tanTries: tries,
        tanWon: true,
      });
      return;
    }

    if (tries >= maxTries) {
      this.reverseOutcome = 'daxian_won';
      this.reverseRoundCount++;
      const actualNo = this.reverseHiddenIndex + 1;
      this.reverseTanLine = `${boxNo}号盒又是空的……居然藏在 ${actualNo} 号盒！行，这把大仙心理战赢了，我认服！`;
      this.render();
      this.onStateChange?.(this.exportState());
      this.onReverseStep?.({
        boxIndex: picked,
        hit: false,
        tries,
        maxTries,
        target: this.reverseTarget,
        tanLine: this.reverseTanLine,
      });
      this.onReverseComplete?.({
        target: this.reverseTarget,
        hiddenIndex: this.reverseHiddenIndex,
        tanTries: tries,
        tanWon: false,
      });
      return;
    }

    const missLines = [
      `${boxNo}号盒空了？嘶……大仙挺能憋啊，下一盒我换个思路！`,
      `怎么 ${boxNo} 号盒是诱饵猪，别急，还有 ${maxTries - tries} 次机会，这次准中！`,
    ];
    this.reverseTanLine = missLines[(tries - 1) % missLines.length];
    this.render();
    this.onStateChange?.(this.exportState());
    this.onReverseStep?.({
      boxIndex: picked,
      hit: false,
      tries,
      maxTries,
      target: this.reverseTarget,
      tanLine: this.reverseTanLine,
    });
    this.scheduleTanNextGuess(900);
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
      !(snapshot.mode === 'normal' && snapshot.round === 2 && snapshot.finishedRound);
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
    if (this.reverseTimer !== null) {
      clearTimeout(this.reverseTimer);
      this.reverseTimer = null;
    }
    this.root.remove();
  }
}
