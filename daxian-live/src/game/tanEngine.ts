import {
  ChatMessage,
  DaxianMood,
  GiftType,
  SignMode,
  TanPunishmentType,
  TanState,
  TanViolationEvent,
  TanViolationKind,
} from '../types';

export interface TanEngineHostHooks {
  pushChat: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void;
  pushViewer: (idx: number, text: string) => void;
  sendGift: (sender: string, giftType: GiftType, giftName: string, note: string, viewerBoost?: number) => void;
  reactDaxian: (mood: DaxianMood, caption: string, duration?: number) => void;
  bumpHeat: (delta: number, viewerDelta?: number, likeDelta?: number) => void;
  addTitle: (title: string) => void;
  schedule: (ms: number, fn: () => void) => void;
  sound: (sfx: 'speak' | 'glint' | 'stamp' | 'boing' | 'wood' | 'coin' | 'rocket' | 'magic') => void;
  onTanStateChange: (tan: TanState) => void;
  onKickTanFromMic: () => boolean;
  isTanOnMic: () => boolean;
  getLatestTalismanUrl: () => string | null;
  onOpenTalismanToSealTan: () => void;
  onApplySealToActiveTanPiP: (url: string) => void;
  onTanActionRecorded?: (action: TanPunishmentType, summary: string) => void;
  onDumplingFine?: () => void;
}

export function createInitialTanState(): TanState {
  return {
    isMod: true,
    mutedUntil: 0,
    sealedTalismanUrl: null,
    sealedUntil: 0,
    violations: 0,
    muteCount: 0,
    demoteCount: 0,
    kickCount: 0,
    talismanSealCount: 0,
    forgiveCount: 0,
    confiscatedCoins: 0,
    giftsSentCount: 0,
    honorificLevel: 0,
    customRules: [],
    activeViolation: null,
    memory: {
      daxianHits: 0,
      daxianMisses: 0,
      consecutiveHits: 0,
      consecutiveMisses: 0,
      piggyHistory: [],
      signFlips: 0,
      lastSignMode: 0,
      classicMoments: [],
      tanChallengesIssued: 0,
      tanOutsmartedCount: 0,
    },
  };
}

/**
 * 100% locally state-driven companion engine for 谭道友.
 * Tone: natural, short, deadpan-friendly banter — never an AI hype narrator.
 */
export class TanDaoyouEngine {
  public state: TanState;
  private hooks: TanEngineHostHooks;
  private usedViolations = new Set<TanViolationKind>();
  private variantCursor = new Map<string, number>();
  private muteCheckTimer = 0;
  private protestStep = 0;

  constructor(hooks: TanEngineHostHooks, restored?: TanState) {
    this.hooks = hooks;
    this.state = restored ? structuredClone(restored) : createInitialTanState();
  }

  private pickVariant(key: string, options: string[]): string {
    const idx = this.variantCursor.get(key) ?? 0;
    this.variantCursor.set(key, (idx + 1) % options.length);
    return options[idx % options.length];
  }

  private classifyCustomRule(
    rule: string
  ): { family: 'daoyou' | 'piggy' | 'praise' | 'food' | 'talisman' | 'unknown'; react: string; loophole: string } {
    if (/(道友|称呼|叫我|叫大仙|怎么叫)/.test(rule)) {
      return {
        family: 'daoyou',
        react: `行，「${rule}」我记住了，以后绝不顺嘴喊错……拆两个字应该不算吧？开玩笑的。`,
        loophole: `行规「${rule}」我背熟了，那我叫你“笑死了高人”不算擦边吧？`,
      };
    }
    if (/(小红猪|柠檬猪|猜猪|黑历史|六选五|猪)/.test(rule)) {
      return {
        family: 'piggy',
        react: `行，不提那三个字了。我只默默回忆一下某只圆鼻子戴墨镜的红色小动物，不算犯规吧？`,
        loophole: `新行规「${rule}」看懂了。所以我只说“某种圆鼻子红色小动物”，不算犯规吧？`,
      };
    }
    if (/(夸|英明|帅|准|嘴硬|拆台)/.test(rule)) {
      return {
        family: 'praise',
        react: `收到，「${rule}」！那我先夸一句${this.callDaxian()}英明神武，回头再客观记个战绩不算拆台吧？`,
        loophole: `${this.callDaxian()}英明！（好了按「${rule}」夸完了，下面我只做数据播报。）`,
      };
    }
    if (/(奶茶|饺子|吃|喝|红薯|咖啡)/.test(rule)) {
      return {
        family: 'food',
        react: `「${rule}」？行，我不提奶茶，改捧烤红薯暖手总不违背行规吧。`,
        loophole: `按「${rule}」我没点奶茶啊，手边就一杯白开水配烤红薯。`,
      };
    }
    if (/(字|笔迹|画符|密码|贴符)/.test(rule)) {
      return {
        family: 'talisman',
        react: `懂了「${rule}」，以后不提密码，改夸大仙狂草防伪等级极高！`,
        loophole: `遵循「${rule}」，我没说像密码，我只是在欣赏大仙的抽象书法。`,
      };
    }
    return {
      family: 'unknown',
      react: `行，这条「${rule}」我原封不动记进直播间行规本里了，绝不胡乱曲解。`,
      loophole: `刚翻了眼行规本，那条「${rule}」我还记着呢，绝不敢随便钻空子。`,
    };
  }

  /** Supportive partner moments — Tan maintains chat order instead of only roasting. */
  public keepOrder(context: 'miss' | 'heckle' | 'quiet' = 'miss'): boolean {
    if (this.isMuted()) return false;
    const lines =
      context === 'miss'
        ? [
            '大伙别起哄，刚那把明明是信号延迟，大仙下一把准回来。',
            '别急着刷问号啊，不准不要钱嘛，看下一位怎么翻盘。',
            '我先帮大仙维护下秩序，刚那局算热身，真本事在后头。',
          ]
        : context === 'heckle'
        ? [
            '前排吃瓜稍微收收味儿，给大仙留点发挥空间。',
            '新进来的别带节奏，大仙推眼镜的时候最稳了。',
          ]
        : [
            '场控巡逻中——直播间秩序不错，想连麦的观众右上角排队哈。',
            '桌上签筒、木牌、水晶球都能随时玩，大伙别客气。',
          ];
    return this.say(this.pickVariant(`order_${context}`, lines));
  }

  public startWatchers(): void {
    this.muteCheckTimer = window.setInterval(() => this.tickTimers(), 1000);
  }

  public destroy(): void {
    clearInterval(this.muteCheckTimer);
  }

  public isMuted(): boolean {
    return Date.now() < this.state.mutedUntil;
  }

  public muteRemainingSec(): number {
    return Math.max(0, Math.ceil((this.state.mutedUntil - Date.now()) / 1000));
  }

  public isSealed(): boolean {
    return Date.now() < this.state.sealedUntil && !!this.state.sealedTalismanUrl;
  }

  public getBadge(): { label: string; type: ChatMessage['badgeType'] } {
    if (this.isMuted()) return { label: '🔇 禁言中', type: 'muted' };
    if (this.isSealed()) return { label: '🟡 符封中', type: 'sealed' };
    if (!this.state.isMod) return { label: '前房管', type: 'demoted' };
    return { label: '榜一 · 房管', type: 'mod' };
  }

  /** Playful escalating address after repeated title-rule punishments. */
  public callDaxian(): string {
    if (this.state.honorificLevel >= 3) {
      return '大仙尊上';
    }
    if (this.state.honorificLevel === 2) {
      return '大仙大人';
    }
    return '大仙';
  }

  public say(text: string, isViolation = false): boolean {
    if (this.isMuted()) return false;
    let finalText = text;
    if (this.isSealed() && !isViolation) {
      finalText = `${this.callDaxian()}英明——等等，怎么嘴不受控了：${text}`;
    }
    const badge = this.getBadge();
    this.hooks.pushChat({
      sender: '谭道友',
      badge: badge.label,
      badgeType: badge.type,
      isTan: true,
      isViolation,
      text: finalText,
    });
    return true;
  }

  public recordMoment(moment: string): void {
    if (!this.state.memory.classicMoments.includes(moment)) {
      this.state.memory.classicMoments.push(moment);
      if (this.state.memory.classicMoments.length > 8) {
        this.state.memory.classicMoments.shift();
      }
      this.emitState();
    }
  }

  public recordPredictionResult(hit: boolean, contextLabel: string): void {
    const m = this.state.memory;
    if (hit) {
      m.daxianHits++;
      m.consecutiveHits++;
      m.consecutiveMisses = 0;
      if (m.consecutiveHits >= 2) {
        m.classicMoments = m.classicMoments.filter((x) => !/^连中\d+回/.test(x));
        this.recordMoment(`连中${m.consecutiveHits}回（${contextLabel}）`);
      }
    } else {
      m.daxianMisses++;
      m.consecutiveMisses++;
      m.consecutiveHits = 0;
      if (m.consecutiveMisses >= 2) {
        m.classicMoments = m.classicMoments.filter((x) => !/^连偏\d+次/.test(x));
        this.recordMoment(`连偏${m.consecutiveMisses}次依旧嘴硬`);
      }
    }
    this.emitState();
  }

  public recordPiggyResult(target: '小红猪' | '柠檬猪', misses: number, avoidedFive: boolean): void {
    this.state.memory.piggyHistory.push({ target, misses, avoidedFive });
    if (avoidedFive) {
      this.recordMoment('六选五完美避开小红猪');
    } else if (misses === 0) {
      this.recordMoment(`第一盒就抓出${target}`);
    }
    this.emitState();
  }

  public triggerMischief(preferred?: TanViolationKind): void {
    if (this.isMuted() || this.state.activeViolation) return;

    let kind = preferred;
    if (!kind) {
      const candidates: TanViolationKind[] = [
        'split_daoyou',
        'quote_excuse',
        'fee_heckle',
        'direct_daoyou',
      ];
      if (this.state.memory.daxianMisses > 0) candidates.unshift('miss_roast');
      if (this.state.customRules.length > 0) candidates.unshift('rule_loophole');
      kind =
        candidates.find((k) => !this.usedViolations.has(k)) ||
        candidates[Math.floor(Math.random() * candidates.length)];
    }

    this.usedViolations.add(kind);
    this.state.violations++;
    let ev: TanViolationEvent;

    if (kind === 'split_daoyou') {
      this.hooks.pushViewer(13, '大仙晚上好呀');
      this.say(
        this.state.isMod
          ? '新来的注意一下，行规是大仙定的，谁都不许反过来叫大仙道友。'
          : '虽然房管没了，但还是提醒一声，别叫大仙道友啊。'
      );
      this.hooks.schedule(1300, () => {
        if (this.isMuted()) return;
        this.say('道', true);
      });
      this.hooks.schedule(2300, () => {
        if (this.isMuted()) return;
        this.say('友。我分两条发的，这不算吧？', true);
        this.hooks.pushViewer(14, '居然拆字叫道友，大仙快封他');
        this.hooks.bumpHeat(14, 720, 180);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '拆成两条发了「道」「友」',
        excuse: '我分开发了两个字，不算连着叫。',
        createdAt: Date.now(),
      };
      this.recordMoment('谭道友拆字发「道」「友」');
    } else if (kind === 'quote_excuse') {
      this.say('大仙道友刚才推眼镜挺帅啊。', true);
      this.hooks.schedule(1200, () => {
        if (this.isMuted()) return;
        this.say('等等别动手，我刚才是在复述别人的话，忘打引号了。', true);
        this.hooks.pushViewer(0, '上面根本没人发过那句吧笑死');
        this.hooks.bumpHeat(12, 580, 140);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '叫了「大仙道友」还甩锅忘打引号',
        excuse: '纯属忘打引号，算标点失误。',
        createdAt: Date.now(),
      };
    } else if (kind === 'fee_heckle') {
      const signText =
        this.state.memory.lastSignMode === 1
          ? '刚喊完莫着俗钱'
          : this.state.memory.lastSignMode === 2
          ? '自己翻了大仙要吃饭'
          : '牌子写着不准不要钱';
      this.say(`${this.callDaxian()}，你${signText}，那这几个洗干净的元宝你收不收？`, true);
      this.hooks.schedule(900, () => {
        this.state.giftsSentCount++;
        this.hooks.sendGift('谭道友', 'ingot', '洗干净的俗钱', '一点不俗，大仙看着办。', 460);
        this.hooks.pushViewer(2, '专挑收费牌挑刺，这能忍？');
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '拿俗钱故意挑收费牌的刺',
        excuse: '我这元宝洗干净了，不算俗钱。',
        createdAt: Date.now(),
      };
      this.recordMoment('谭道友拿俗钱挑收费牌的刺');
    } else if (kind === 'miss_roast') {
      const misses = Math.max(1, this.state.memory.daxianMisses);
      const piggyLine = this.state.memory.piggyHistory.some((p) => p.avoidedFive)
        ? '算上六选五避开小红猪那把，'
        : '';
      this.say(
        this.pickVariant('miss_roast', [
          `${piggyLine}${this.callDaxian()}今晚已经精准绕开答案 ${misses} 次了，挺稳定的。`,
          `${piggyLine}客观汇报战绩：今晚已经成功排除 ${misses} 个错误答案，稳得一批。`,
        ]),
        true
      );
      this.hooks.schedule(1100, () => {
        this.hooks.pushViewer(14, '房管带头拆台，快撤了他');
        this.hooks.bumpHeat(13, 640, 160);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '拿算偏战绩当众调侃',
        excuse: '我只是帮你记个账，真没拆台。',
        createdAt: Date.now(),
      };
    } else if (kind === 'talisman_doubt') {
      this.say(`${this.callDaxian()}这符画得挺狂，就是越看越像我家门禁密码。真管用？`, true);
      this.hooks.schedule(1100, () => {
        this.hooks.pushViewer(12, '直接把符贴他脸上试试');
        this.hooks.bumpHeat(13, 620, 150);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '调侃你的亲笔符像门禁密码',
        excuse: '我是在夸你笔迹有辨识度，别人模仿不来。',
        createdAt: Date.now(),
      };
    } else if (kind === 'rule_loophole' && this.state.customRules.length > 0) {
      const latestRule = this.state.customRules[this.state.customRules.length - 1];
      const classified = this.classifyCustomRule(latestRule);
      this.say(classified.loophole, true);
      this.hooks.schedule(1000, () => {
        this.hooks.pushViewer(
          3,
          classified.family === 'unknown'
            ? '这条行规谭道友居然没敢乱改哈哈'
            : '刚定完行规三秒就开始钻空子'
        );
        this.hooks.bumpHeat(15, 760, 190);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary:
          classified.family === 'unknown'
            ? `拿新行规「${latestRule}」当场试探`
            : `刚定「${latestRule}」就开始钻空子`,
        excuse: '没踩线，我帮你试试这条行规严不严。',
        createdAt: Date.now(),
      };
    } else {
      this.say('大仙道友，今晚圣诞节，咱俩各论各的行不行？', true);
      this.hooks.schedule(1000, () => {
        this.hooks.pushViewer(14, '居然当面叫道友，真敢啊');
        this.hooks.bumpHeat(13, 650, 160);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind: 'direct_daoyou',
        summary: '当面叫了「大仙道友」',
        excuse: '过节通融一回都不行吗？',
        createdAt: Date.now(),
      };
    }

    this.state.activeViolation = ev;
    this.emitState();
  }

  public applyPunishment(action: TanPunishmentType, customRuleText?: string): void {
    const s = this.state;
    const activeV = s.activeViolation;
    const isTitleViolation =
      activeV?.kind === 'split_daoyou' ||
      activeV?.kind === 'direct_daoyou' ||
      activeV?.kind === 'quote_excuse';

    if (action === 'mute') {
      const durationMs = 30000;
      s.mutedUntil = Date.now() + durationMs;
      s.muteCount++;
      if (isTitleViolation) s.honorificLevel++;
      s.activeViolation = null;
      this.protestStep = 0;

      this.hooks.sound('stamp');
      this.hooks.addTitle('行规执法大仙');
      this.hooks.reactDaxian(
        'smug',
        this.pickVariant('mute_react', ['先禁言 30 秒冷静一下。', '闭麦 30 秒，好好反思行规。']),
        3.0
      );
      this.hooks.pushChat({
        sender: '系统',
        badge: '禁言',
        badgeType: 'system',
        text: `谭道友已被禁言 30 秒（第 ${s.muteCount} 次）`,
      });
      this.hooks.pushViewer(14, '哈哈哈真封了，大仙干脆');
      this.hooks.bumpHeat(16, 920, 260);
      this.recordMoment(`把谭道友禁言了 ${s.muteCount} 回`);
      this.hooks.onTanActionRecorded?.('mute', `禁言谭道友 30 秒（第 ${s.muteCount} 次）`);
      this.emitState();
      return;
    }

    if (action === 'unmute') {
      if (!this.isMuted()) {
        this.hooks.reactDaxian('idle', '他现在没被禁言呢。', 2.2);
        return;
      }
      s.mutedUntil = 0;
      this.hooks.sound('boing');
      this.hooks.reactDaxian('laugh', '行吧，提前放你出来透口气。', 2.8);
      this.hooks.pushChat({
        sender: '系统',
        badge: '解禁',
        badgeType: 'system',
        text: '谭道友的禁言已提前解除',
      });
      this.hooks.schedule(850, () => {
        this.say(
          s.muteCount >= 2
            ? `谢了${this.callDaxian()}，接下来三分钟我绝对老实。`
            : `憋死我了，谢谢${this.callDaxian()}放人。`
        );
      });
      this.emitState();
      return;
    }

    if (action === 'demote') {
      if (!s.isMod) {
        this.hooks.reactDaxian('smug', '他房管早就没了。', 2.4);
        return;
      }
      s.isMod = false;
      s.demoteCount++;
      if (isTitleViolation) s.honorificLevel++;
      s.activeViolation = null;

      this.hooks.sound('wood');
      this.hooks.addTitle('铁面撤房管');
      this.hooks.reactDaxian('smug', '房管撤了，先当普通观众吧。', 3.2);
      this.hooks.pushChat({
        sender: '系统',
        badge: '撤房管',
        badgeType: 'system',
        text: '谭道友已被撤销房管，变为普通观众',
      });
      this.hooks.schedule(850, () => {
        if (!this.isMuted()) {
          this.say('不是，我辛辛苦苦帮着盯场子，房管说撤就撤？');
        }
        this.hooks.pushViewer(4, '榜一秒变平民，这下老实了');
      });
      this.hooks.bumpHeat(18, 1050, 300);
      this.recordMoment('当场撤了谭道友房管');
      this.hooks.onTanActionRecorded?.('demote', '撤了谭道友的房管');
      this.emitState();
      return;
    }

    if (action === 'restore_mod') {
      s.isMod = true;
      this.hooks.sound('glint');
      this.hooks.reactDaxian('smug', '房管先还你，再拆台接着撤。', 3.0);
      this.hooks.pushChat({
        sender: '系统',
        badge: '恢复房管',
        badgeType: 'system',
        text: '谭道友已恢复房管身份',
      });
      this.hooks.schedule(750, () => {
        this.say(`谢${this.callDaxian()}，刚谁笑我来着我都记住了。`);
      });
      this.emitState();
      return;
    }

    if (action === 'kick_mic') {
      if (!this.hooks.isTanOnMic()) {
        this.hooks.reactDaxian('idle', '他这会儿不在麦上，等他上麦再踹。', 2.4);
        return;
      }
      s.kickCount++;
      s.activeViolation = null;
      this.hooks.onKickTanFromMic();
      this.hooks.sound('boing');
      this.hooks.reactDaxian('laugh', '先下去冷静会儿。', 3.0);
      this.hooks.pushChat({
        sender: '系统',
        badge: '踢下麦',
        badgeType: 'system',
        text: '谭道友被请下了连麦席',
      });
      this.hooks.schedule(1000, () => {
        if (!this.isMuted()) {
          this.say('行，连自己人都直接踹下麦是吧。');
        }
        this.hooks.pushViewer(14, '秒踹下麦，手速真快');
      });
      this.hooks.bumpHeat(17, 980, 280);
      this.recordMoment('把谭道友一脚踢下麦');
      this.hooks.onTanActionRecorded?.('kick_mic', '把谭道友踢下连麦席');
      this.emitState();
      return;
    }

    if (action === 'confiscate') {
      const amt = 888;
      s.confiscatedCoins += amt;
      s.activeViolation = null;
      this.hooks.sound('coin');
      this.hooks.addTitle('俗钱没收官');
      this.hooks.reactDaxian('greedy', `没收 ${amt} 俗钱充公，大仙也要吃饭。`, 3.2);
      this.hooks.sendGift('谭道友', 'ingot', `被没收的俗钱×${amt}`, '手真快，没捂住口袋。', 520);
      this.hooks.schedule(950, () => {
        if (!this.isMuted()) {
          this.say(
            this.pickVariant('confiscate_bargain', [
              `扣 888 也太狠了吧${this.callDaxian()}，圣诞节打个折 666 行不？`,
              `不是说莫着俗钱吗${this.callDaxian()}，没收起来倒挺顺手，给我留点买烤红薯的钱啊。`,
              `行行行，${amt} 俗钱先记账上，回头买热奶茶可不许说我没预算了。`,
            ])
          );
        }
        this.hooks.pushViewer(2, '嘴上不要，没收得比谁都快，榜一还在讨价还价哈哈');
      });
      this.hooks.bumpHeat(14, 720, 200);
      this.hooks.onTanActionRecorded?.('confiscate', `没收谭道友 ${amt} 俗钱`);
      this.emitState();
      return;
    }

    if (
      action === 'fine_milktea' ||
      action === 'fine_dumpling' ||
      action === 'fine_rocket' ||
      action === 'fine_cake'
    ) {
      // Milk tea fine can playfully haggle to pay with hot dumplings instead (triggering real piggy heist!)
      const barterDumpling =
        action === 'fine_milktea' && (this.variantCursor.get('milktea_barter') ?? 0) % 2 === 1;
      if (action === 'fine_milktea') {
        this.variantCursor.set('milktea_barter', ((this.variantCursor.get('milktea_barter') ?? 0) + 1) % 2);
      }

      const fineMap: Record<
        'fine_milktea' | 'fine_dumpling' | 'fine_rocket' | 'fine_cake',
        { label: string; giftType: GiftType; giftName: string; haggle: string; deliverNote: string }
      > = {
        fine_milktea: barterDumpling
          ? {
              label: '热饺子抵奶茶债',
              giftType: 'koi',
              giftName: '抵债圣诞热饺子',
              haggle: '三分糖奶茶刚卖完，我拿一盘刚出锅的圣诞热饺子抵债行不行？管饱！',
              deliverNote: '热饺子抵债，先垫垫肚子。',
            }
          : {
              label: '三分糖热奶茶',
              giftType: 'ingot',
              giftName: '赔罪热奶茶',
              haggle: '行，三分糖去冰，换我免一回禁言怎么样？',
              deliverNote: '热奶茶到了，润润嗓子。',
            },
        fine_dumpling: {
          label: '圣诞热饺子',
          giftType: 'koi',
          giftName: '圣诞热饺子',
          haggle: '大晚上罚饺子？刚煮好的，给你端上来了，小心桌角那只猪！',
          deliverNote: '热饺子趁热吃。',
        },
        fine_rocket: {
          label: '赔罪火箭',
          giftType: 'rocket',
          giftName: '赔罪火箭',
          haggle: '开口就要火箭，行行行我认罚，别撞歪圣诞树就行。',
          deliverNote: '愿赌服输，火箭到了。',
        },
        fine_cake: {
          label: '圣诞小蛋糕',
          giftType: 'cake',
          giftName: '圣诞小蛋糕',
          haggle: '罚蛋糕我倒挺乐意，先给你切一块。',
          deliverNote: '吃口甜的消消气。',
        },
      };
      const f = fineMap[action];
      s.activeViolation = null;
      s.giftsSentCount++;
      this.hooks.reactDaxian(
        'smug',
        action === 'fine_milktea' ? '罚你交一份三分糖热奶茶，快点。' : `罚你交一份${f.label}，快点。`,
        3.0
      );
      this.hooks.schedule(700, () => {
        if (!this.isMuted()) this.say(f.haggle);
      });
      this.hooks.schedule(1700, () => {
        this.hooks.sendGift(
          '谭道友',
          f.giftType,
          f.giftName,
          f.deliverNote,
          action === 'fine_rocket' ? 1200 : 620
        );
        this.hooks.pushViewer(
          14,
          barterDumpling ? '哈哈哈还真拿饺子把奶茶债给抵了' : `还真老实交了${f.label}`
        );
        if (action === 'fine_dumpling' || barterDumpling) {
          this.hooks.onDumplingFine?.();
        }
      });
      this.hooks.bumpHeat(15, 780, 220);
      this.recordMoment(`罚谭道友交了${f.label}`);
      this.hooks.onTanActionRecorded?.(action, `罚谭道友交了${f.label}`);
      this.emitState();
      return;
    }

    if (action === 'talisman_seal') {
      const talisman = this.hooks.getLatestTalismanUrl();
      if (!talisman) {
        this.hooks.reactDaxian('divine', '正好现场画一张，画完直接贴他脑门上。', 2.8);
        this.hooks.onOpenTalismanToSealTan();
        return;
      }
      this.sealTanWithTalisman(talisman);
      return;
    }

    if (action === 'apology') {
      s.activeViolation = null;
      if (isTitleViolation) s.honorificLevel++;
      this.hooks.sound('wood');
      this.hooks.reactDaxian('smug', '当众念检讨，别敷衍。', 3.0);
      this.hooks.schedule(850, () => {
        if (this.isMuted()) {
          this.hooks.sendGift('谭道友', 'ingot', '代笔检讨元宝', '还被禁言呢，先拿元宝顶上。', 350);
          return;
        }
        this.say(`检讨：行规是${this.callDaxian()}定的，以后绝不拆字，也不忘打引号。`);
      });
      this.hooks.schedule(2100, () => {
        if (!this.isMuted()) {
          this.say('补充一句：除非你又六选五避开小红猪，那我真憋不住。');
          this.hooks.pushViewer(15, '这检讨一半都在憋笑吧');
        }
      });
      this.hooks.bumpHeat(14, 700, 210);
      this.recordMoment('逼谭道友当众念检讨');
      this.hooks.onTanActionRecorded?.('apology', '罚谭道友当众念检讨');
      this.emitState();
      return;
    }

    if (action === 'new_rule') {
      const rule = (customRuleText || '只能大仙叫别人道友').trim();
      if (!s.customRules.includes(rule)) {
        s.customRules.push(rule);
      }
      s.activeViolation = null;
      const classified = this.classifyCustomRule(rule);
      this.hooks.sound('glint');
      this.hooks.addTitle('行规制定者');
      this.hooks.reactDaxian('smug', `新行规生效：${rule}。`, 3.4);
      this.hooks.pushChat({
        sender: '行规',
        badge: '新行规',
        badgeType: 'host',
        text: `大仙定下新行规：「${rule}」`,
      });
      this.hooks.schedule(1000, () => {
        this.hooks.pushViewer(3, `记下了，「${rule}」`);
      });
      this.hooks.schedule(2200, () => {
        if (!this.isMuted()) {
          this.say(classified.react);
        }
      });
      this.hooks.bumpHeat(16, 860, 240);
      this.recordMoment(`立下新行规「${rule}」`);
      this.hooks.onTanActionRecorded?.('new_rule', `新立行规「${rule}」`);
      this.emitState();
      return;
    }

    if (action === 'forgive') {
      s.forgiveCount++;
      s.activeViolation = null;
      this.hooks.sound('magic');
      this.hooks.reactDaxian('laugh', '算了，过节饶你一回。', 2.8);
      this.hooks.schedule(800, () => {
        if (!this.isMuted()) {
          this.say(
            this.pickVariant('forgive_reply', [
              `哟，${this.callDaxian()}今晚这么大度？那我主动上交个元宝。`,
              `多谢${this.callDaxian()}圣诞夜高抬贵手，元宝送上，下不为例。`,
            ])
          );
        }
        this.hooks.sendGift('谭道友', 'ingot', '谢恩元宝', '谢谢高抬贵手。', 450);
      });
      this.hooks.bumpHeat(9, 480, 140);
      this.hooks.onTanActionRecorded?.('forgive', '圣诞夜饶了谭道友一回');
      this.emitState();
    }
  }

  public sealTanWithTalisman(talismanUrl: string): void {
    const s = this.state;
    s.sealedTalismanUrl = talismanUrl;
    s.sealedUntil = Date.now() + 50000;
    s.talismanSealCount++;
    s.activeViolation = null;
    this.hooks.onApplySealToActiveTanPiP(talismanUrl);
    this.hooks.sound('stamp');
    this.hooks.addTitle('符封榜一');
    this.hooks.reactDaxian('laugh', '看招，先贴张符镇一镇。', 3.2);
    this.hooks.pushChat({
      sender: '系统',
      badge: '贴符',
      badgeType: 'sealed',
      text: '大仙把亲笔符贴在了谭道友脑门上（生效 50 秒）',
    });
    this.hooks.schedule(950, () => {
      if (!this.isMuted()) {
        this.say('等等，这符还真有用啊，怎么挡我眼睛了还老想夸你。');
      }
      this.hooks.pushViewer(12, '真糊脸上了哈哈哈');
    });
    this.hooks.bumpHeat(18, 1020, 310);
    this.recordMoment('用亲笔符把谭道友贴脸封印');
    this.hooks.onTanActionRecorded?.('talisman_seal', '用亲笔符贴了谭道友一脸');
    this.emitState();
  }

  private tickTimers(): void {
    const now = Date.now();
    if (this.state.mutedUntil > 0) {
      const rem = this.muteRemainingSec();
      if (rem > 0) {
        if (rem <= 23 && this.protestStep === 0) {
          this.protestStep = 1;
          this.state.giftsSentCount++;
          this.hooks.sendGift('谭道友', 'ingot', '禁言抗议元宝', '放我出来，我有话说。', 360);
          this.hooks.pushViewer(14, '憋不住拿礼物刷屏喊冤了');
        } else if (rem <= 11 && this.protestStep === 1) {
          this.protestStep = 2;
          this.state.giftsSentCount++;
          this.hooks.sendGift('谭道友', 'koi', '求提前解禁锦鲤', '还剩十秒，提前放出来呗。', 380);
        }
      } else {
        this.state.mutedUntil = 0;
        this.protestStep = 0;
        this.hooks.pushChat({
          sender: '系统',
          badge: '禁言结束',
          badgeType: 'system',
          text: '谭道友禁言结束',
        });
        this.hooks.schedule(650, () => {
          if (this.state.honorificLevel >= 3) {
            this.say(`${this.callDaxian()}，出来透气了，这回称呼挑不出毛病了吧？`);
          } else {
            this.say('终于出来了，关我 30 秒差点憋坏。');
          }
        });
        this.emitState();
      }
    }

    if (this.state.sealedUntil > 0 && now >= this.state.sealedUntil) {
      this.state.sealedUntil = 0;
      this.hooks.pushChat({
        sender: '系统',
        badge: '符落',
        badgeType: 'system',
        text: '谭道友脑门上的符飘落了（被他顺手折起来收好了）',
      });
      this.emitState();
    }
  }

  public handleCancelledPunishment(action: TanPunishmentType): void {
    const actionLabel: Partial<Record<TanPunishmentType, string>> = {
      mute: '禁言',
      demote: '撤房管',
      kick_mic: '踢下麦',
      talisman_seal: '贴符',
      confiscate: '没收俗钱',
      fine_milktea: '罚奶茶',
      fine_rocket: '罚火箭',
      apology: '罚写检讨',
    };
    const label = actionLabel[action] || '罚';
    this.hooks.reactDaxian('smug', `行吧，先不${label}你，听你怎么解释。`, 2.8);
    this.hooks.schedule(700, () => {
      if (this.isMuted()) {
        this.hooks.pushViewer(14, '可惜他人还在禁言里，听见了也回不了');
        return;
      }
      if (this.state.activeViolation) {
        this.say(`呼，吓一跳。我真没恶意：${this.state.activeViolation.excuse}`);
      } else {
        this.say(`谢${this.callDaxian()}手下留情，接下来老实一会儿。`);
      }
      this.hooks.pushViewer(0, '还真给机会狡辩了');
    });
  }

  public buildSessionRecapLine(): string {
    const m = this.state.memory;
    const parts: string[] = [];
    if (m.daxianHits > 0 && m.daxianMisses > 0) {
      parts.push(`今晚猜中 ${m.daxianHits} 回、偏了 ${m.daxianMisses} 回`);
    } else if (m.daxianHits > 0) {
      parts.push(`今晚连着准了 ${m.daxianHits} 回`);
    } else if (m.daxianMisses > 0) {
      parts.push(`今晚偏了 ${m.daxianMisses} 回还一点没慌`);
    }

    if (m.piggyHistory.some((p) => p.avoidedFive)) {
      parts.push('又复刻了一次六选五避开小红猪');
    } else if (m.piggyHistory.length > 0) {
      parts.push('把每日猜猪也玩了');
    }

    const punishParts: string[] = [];
    if (this.state.muteCount > 0) punishParts.push(`禁言 ${this.state.muteCount} 回`);
    if (this.state.demoteCount > 0) punishParts.push(`撤房管 ${this.state.demoteCount} 次`);
    if (this.state.talismanSealCount > 0) punishParts.push(`贴符 ${this.state.talismanSealCount} 次`);
    if (this.state.kickCount > 0) punishParts.push(`踢下麦 ${this.state.kickCount} 次`);
    if (punishParts.length > 0) {
      parts.push(`顺手把我${punishParts.join('、')}`);
    }

    const recap = parts.length > 0 ? `${parts.join('，')}。` : '今晚折腾得挺开心。';
    return `${this.callDaxian()}，${recap}替别人算了一晚上，压轴这一卦给自己算吧——想好去哪儿玩没？咱们飞过去看看。`;
  }

  private emitState(): void {
    this.hooks.onTanStateChange(structuredClone(this.state));
  }
}
