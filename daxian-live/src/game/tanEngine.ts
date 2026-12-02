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
 * Dedicated State Machine & Comedy Engine for 谭道友:
 * Producer, Top VIP, Chief Magic Tester, Professional Heckler & Habitual Rule-Breaker.
 */
export class TanDaoyouEngine {
  public state: TanState;
  private hooks: TanEngineHostHooks;
  private usedViolations = new Set<TanViolationKind>();
  private muteCheckTimer = 0;
  private protestStep = 0;

  constructor(hooks: TanEngineHostHooks, restored?: TanState) {
    this.hooks = hooks;
    this.state = restored ? structuredClone(restored) : createInitialTanState();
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
    if (!this.state.isMod) return { label: '前房管·平民', type: 'demoted' };
    return { label: '榜一 · 场控', type: 'mod' };
  }

  /** Dynamic honorifics that escalate hilariously after repeated title-rule punishments! */
  public callDaxian(): string {
    if (this.state.honorificLevel >= 3) {
      return '至高无上·行规亲定者·笑死了大仙尊上大人';
    }
    if (this.state.honorificLevel === 2) {
      return '英明神武的大仙大人';
    }
    return '大仙';
  }

  public say(text: string, isViolation = false): boolean {
    if (this.isMuted()) return false;
    let finalText = text;
    if (this.isSealed() && !isViolation) {
      finalText = `【灵符镇压中】${this.callDaxian()}英明神武！……等等我怎么嘴飘了：${text}`;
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
        m.classicMoments = m.classicMoments.filter((x) => !/^连准\d+发/.test(x));
        this.recordMoment(`连准${m.consecutiveHits}发（${contextLabel}）`);
      }
    } else {
      m.daxianMisses++;
      m.consecutiveMisses++;
      m.consecutiveHits = 0;
      if (m.consecutiveMisses >= 2) {
        m.classicMoments = m.classicMoments.filter((x) => !/^搞笑连偏\d+次/.test(x));
        this.recordMoment(`搞笑连偏${m.consecutiveMisses}次仍气场全开`);
      }
    }
    this.emitState();
  }

  public recordPiggyResult(target: '小红猪' | '柠檬猪', misses: number, avoidedFive: boolean): void {
    this.state.memory.piggyHistory.push({ target, misses, avoidedFive });
    if (avoidedFive) {
      this.recordMoment('六选一精准避开小红猪五连绝世');
    } else if (misses === 0) {
      this.recordMoment(`一发入魂揪出${target}`);
    }
    this.emitState();
  }

  /**
   * Trigger a handcrafted, context-aware intentional violation or mischief stunt by Tan Daoyou!
   */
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
      kind = candidates.find((k) => !this.usedViolations.has(k)) || candidates[Math.floor(Math.random() * candidates.length)];
    }

    this.usedViolations.add(kind);
    this.state.violations++;
    let ev: TanViolationEvent;

    if (kind === 'split_daoyou') {
      // Classic loophole gag: warns someone else, then splits "道" and "友" into 2 messages!
      this.hooks.pushViewer(13, '哈喽大仙！今晚麋鹿停哪啦？');
      this.say(
        this.state.isMod
          ? '⚠️ 提醒全体新观众：行规是大仙定的，谁都不许反过来叫大仙道友！'
          : '虽然我房管被撤了，但还是要提醒大家：千万别叫大仙道友啊！'
      );
      this.hooks.schedule(1400, () => {
        if (this.isMuted()) return;
        this.say('道', true);
      });
      this.hooks.schedule(2400, () => {
        if (this.isMuted()) return;
        this.say('友，你看我分开发了两个独立汉字，这可不算违反行规吧😏', true);
        this.hooks.pushViewer(14, '卧槽！！榜一当场卡BUG拆字叫大仙道友！！大仙快禁言他！！');
        this.hooks.bumpHeat(14, 720, 180);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '拆字分开发「道」「友」钻行规漏洞！',
        excuse: '我分开发了两个独立汉字，按语法不构成违规！',
        createdAt: Date.now(),
      };
      this.recordMoment('谭道友拆字「道」「友」钻行规漏洞');
    } else if (kind === 'quote_excuse') {
      this.say('哈哈哈哈大仙道友这波推眼镜帅呆了！', true);
      this.hooks.schedule(1200, () => {
        if (this.isMuted()) return;
        this.say('等下！！别急着动手，我刚才是在引用某条弹幕，只是手滑漏打引号了！', true);
        this.hooks.pushViewer(0, '哈哈哈哈这狡辩太丝滑了，楼上根本没人发过那句话！');
        this.hooks.bumpHeat(12, 580, 140);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '公然叫「大仙道友」还甩锅给“漏打引号”！',
        excuse: '纯属学术引用漏打引号，属于标点事故不是行规事故！',
        createdAt: Date.now(),
      };
    } else if (kind === 'fee_heckle') {
      const signText =
        this.state.memory.lastSignMode === 1
          ? '刚喊完莫着俗钱'
          : this.state.memory.lastSignMode === 2
          ? '自己翻出“大仙也要吃饭”'
          : '牌子上明写着“不准不要钱”';
      this.say(`咳咳，${this.callDaxian()}，你${signText}，那我发个洗过澡的“不俗之钱”你收不收？`, true);
      this.hooks.schedule(900, () => {
        this.state.giftsSentCount++;
        this.hooks.sendGift('谭道友', 'ingot', '洗过澡的俗钱元宝', '这钱完全不俗，大仙敢不敢没收？', 460);
        this.hooks.pushViewer(2, '哈哈哈哈榜一拿俗钱精准碰瓷，大仙快立个收费新规治他！');
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '质疑收费标准并拿「洗过澡的俗钱」挑衅！',
        excuse: '我这元宝经过高温消毒，根本不属于俗钱范畴！',
        createdAt: Date.now(),
      };
      this.recordMoment('谭道友拿“不俗的俗钱”质疑收费标准');
    } else if (kind === 'miss_roast') {
      const misses = Math.max(1, this.state.memory.daxianMisses);
      const piggyLine = this.state.memory.piggyHistory.some((p) => p.avoidedFive)
        ? '加上六选五精准避开小红猪那把'
        : '加上刚才那波惊天反转';
      this.say(
        `本首席测试员记账啦：${piggyLine}，${this.callDaxian()}今晚已经精准绕开真相第 ${misses} 次了！要不我给您定做一面“反向明灯”锦旗？😂`,
        true
      );
      this.hooks.schedule(1100, () => {
        this.hooks.pushViewer(14, '哈哈哈哈榜一翻旧账拆台太欠揍了！大仙快撤他房管！');
        this.hooks.bumpHeat(13, 640, 160);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '拿今晚算偏战绩公开拆台，要送“反向明灯”锦旗！',
        excuse: '我这是严谨的数据复盘，绝非拆台！',
        createdAt: Date.now(),
      };
    } else if (kind === 'talisman_doubt') {
      this.say(
        `${this.callDaxian()}刚才亲笔写的符字体确实狂帅……就是我怎么越看越像我家Wi-Fi密码？真有法力吗，有本事贴我头上试试？😏`,
        true
      );
      this.hooks.schedule(1100, () => {
        this.hooks.pushViewer(12, '榜一公开质疑大仙亲笔灵符！快用【贴符封印】糊他一脸！');
        this.hooks.bumpHeat(13, 620, 150);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: '调侃大仙亲笔灵符像 Wi-Fi 密码，挑衅求贴符！',
        excuse: '我那是夸大仙笔迹加密等级高、别人抄不走！',
        createdAt: Date.now(),
      };
    } else if (kind === 'rule_loophole' && this.state.customRules.length > 0) {
      const latestRule = this.state.customRules[this.state.customRules.length - 1];
      this.say(
        `新行规「${latestRule}」我认真研读完了！所以我现在只提“某种粉色四条腿圆鼻小生物”，而且句尾加了“大仙英明”，完美卡在边界线外对吧？😏`,
        true
      );
      this.hooks.schedule(1000, () => {
        this.hooks.pushViewer(3, '哈哈哈哈新行规刚定三秒，谭道友就成为首个边界测试员！');
        this.hooks.bumpHeat(15, 760, 190);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind,
        summary: `刚定新行规「${latestRule}」就公然找漏洞试探！`,
        excuse: '法无禁止皆可为，我是帮大仙做规则压力测试！',
        createdAt: Date.now(),
      };
    } else {
      this.say('大仙道友晚上好呀！今天怎么不让我叫道友了，咱俩各论各的行不行？😂', true);
      this.hooks.schedule(1000, () => {
        this.hooks.pushViewer(14, '卧槽！谭道友正面硬刚称谓行规！大仙这能忍？！');
        this.hooks.bumpHeat(13, 650, 160);
      });
      ev = {
        id: `v-${Date.now()}`,
        kind: 'direct_daoyou',
        summary: '正面违抗称谓行规，居然想跟大仙“各论各的”！',
        excuse: '圣诞夜特赦一次都不行吗大仙？',
        createdAt: Date.now(),
      };
    }

    this.state.activeViolation = ev;
    this.emitState();
  }

  /**
   * Execute a genuine stateful punishment or mercy action from Daxian!
   * Every punishment alters real game state, visual indicators, and subsequent broadcast events.
   */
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
        `给谭道友安排 30 秒禁言大礼包！再钻漏洞直接加钟！`,
        3.4
      );
      this.hooks.pushChat({
        sender: '直播间执法',
        badge: '禁言生效',
        badgeType: 'system',
        text: `主播【笑死了大仙】已将【谭道友】临时禁言 30 秒！（累计第 ${s.muteCount} 次）`,
      });
      this.hooks.pushViewer(14, '哈哈哈哈榜一大哥喜提禁言！大仙威武！！👏');
      this.hooks.bumpHeat(16, 920, 260);
      this.recordMoment(`当众把谭道友禁言（累计${s.muteCount}次）`);
      this.hooks.onTanActionRecorded?.('mute', `禁言谭道友 30 秒（累计第 ${s.muteCount} 次）`);
      this.emitState();
      return;
    }

    if (action === 'unmute') {
      if (!this.isMuted()) {
        this.hooks.reactDaxian('idle', '谭道友现在没被禁言呀，想关他随时点禁言！', 2.4);
        return;
      }
      s.mutedUntil = 0;
      this.hooks.sound('boing');
      this.hooks.reactDaxian('laugh', '看你刷礼物挺委屈的，提前放你出来透口气！', 3.0);
      this.hooks.pushChat({
        sender: '直播间执法',
        badge: '提前解禁',
        badgeType: 'system',
        text: `主播提前解除了【谭道友】的禁言。`,
      });
      this.hooks.schedule(900, () => {
        this.say(
          s.muteCount >= 2
            ? `呼……终于能打字了！谢谢${this.callDaxian()}网开一面！我发誓接下来三分钟绝不嘴瓢！（三分钟后另算）`
            : `憋死我了！谢谢${this.callDaxian()}提前放人！不过刚才那波拆字我还是坚持申诉一秒钟哈哈`
        );
      });
      this.emitState();
      return;
    }

    if (action === 'demote') {
      if (!s.isMod) {
        this.hooks.reactDaxian('smug', '他房管早就撸光了，现在就是个普通吃瓜道友！', 2.6);
        return;
      }
      s.isMod = false;
      s.demoteCount++;
      if (isTitleViolation) s.honorificLevel++;
      s.activeViolation = null;

      this.hooks.sound('wood');
      this.hooks.addTitle('铁面无私撤房管');
      this.hooks.reactDaxian('smug', '房管撤销！榜一大哥从此刻起降为野生吃瓜平民！', 3.5);
      this.hooks.pushChat({
        sender: '直播间执法',
        badge: '撤销房管',
        badgeType: 'system',
        text: `主播撤销了【谭道友】的场控房管权限，身份变更为【前房管·平民】！`,
      });
      this.hooks.schedule(900, () => {
        if (!this.isMuted()) {
          this.say(`？？？我一个帮您扶机位、做海报、递小纸条的榜一，房管说撤就撤？！公屏兄弟们帮我评评理！`);
        }
        this.hooks.pushViewer(4, '哈哈哈哈榜一变草民！再也不能拿房管牌子吓唬我们了！');
      });
      this.hooks.bumpHeat(18, 1050, 300);
      this.recordMoment('大仙当场撤销谭道友房管身份');
      this.hooks.onTanActionRecorded?.('demote', '当场撤销谭道友房管身份');
      this.emitState();
      return;
    }

    if (action === 'restore_mod') {
      s.isMod = true;
      this.hooks.sound('glint');
      this.hooks.reactDaxian('smug', '看你认错态度还行，房管牌子先还你，再违规双倍没收！', 3.2);
      this.hooks.pushChat({
        sender: '直播间执法',
        badge: '恢复房管',
        badgeType: 'system',
        text: `主播恢复了【谭道友】的【榜一 · 场控】房管身份！`,
      });
      this.hooks.schedule(800, () => {
        this.say(`谢${this.callDaxian()}恩典！！官复原职啦！刚笑我变平民的几个观众我都拿小本本记住了😏`);
      });
      this.emitState();
      return;
    }

    if (action === 'kick_mic') {
      if (!this.hooks.isTanOnMic()) {
        this.hooks.reactDaxian('idle', '谭道友这会儿没在麦上，等他上麦再一脚踹下去！', 2.6);
        return;
      }
      s.kickCount++;
      s.activeViolation = null;
      this.hooks.onKickTanFromMic();
      this.hooks.sound('boing');
      this.hooks.reactDaxian('laugh', '一脚踢下连麦席！去公屏冷静三分钟！', 3.4);
      this.hooks.pushChat({
        sender: '直播间执法',
        badge: '踢下连麦',
        badgeType: 'system',
        text: `主播一脚将【谭道友】踢下了连麦席！`,
      });
      this.hooks.schedule(1100, () => {
        if (!this.isMuted()) {
          this.say(`好家伙！！活久见，幕后制作人直接被主播踢下麦了😂 大家给我作证啊！`);
        }
        this.hooks.pushViewer(14, '哈哈哈哈连麦席弹射起步！节目效果炸裂！！');
      });
      this.hooks.bumpHeat(17, 980, 280);
      this.recordMoment('大仙把谭道友一脚踢下连麦席');
      this.hooks.onTanActionRecorded?.('kick_mic', '把谭道友一脚踢下连麦席');
      this.emitState();
      return;
    }

    if (action === 'confiscate') {
      const amt = 888;
      s.confiscatedCoins += amt;
      s.activeViolation = null;
      this.hooks.sound('coin');
      this.hooks.addTitle('俗钱没收官');
      this.hooks.reactDaxian('greedy', `这波违规没收虚拟俗钱 ${amt} 元宝充公！大仙也要吃饭！`, 3.4);
      this.hooks.sendGift('谭道友', 'ingot', `被没收的俗钱×${amt}`, '大仙手真快，我还没来得及捂住口袋！', 520);
      this.hooks.schedule(1000, () => {
        if (!this.isMuted()) {
          this.say(`不是说好莫着俗钱的吗${this.callDaxian()}！！怎么一没收手速比谁都快😂`);
        }
        this.hooks.pushViewer(2, '嘴上莫着俗钱，没收起来毫不手软哈哈哈哈');
      });
      this.hooks.bumpHeat(14, 720, 200);
      this.hooks.onTanActionRecorded?.('confiscate', `没收谭道友虚拟俗钱 ${amt} 元宝`);
      this.emitState();
      return;
    }

    if (
      action === 'fine_milktea' ||
      action === 'fine_dumpling' ||
      action === 'fine_rocket' ||
      action === 'fine_cake'
    ) {
      const fineMap: Record<
        'fine_milktea' | 'fine_dumpling' | 'fine_rocket' | 'fine_cake',
        { label: string; giftType: GiftType; giftName: string; haggle: string; deliverNote: string }
      > = {
        fine_milktea: {
          label: '三分糖去冰热奶茶',
          giftType: 'ingot',
          giftName: '赔罪热奶茶大礼包',
          haggle: '罚热奶茶？加双份珍珠波霸换我免于禁言行不行！',
          deliverNote: '三分糖去冰热奶茶奉上，大仙润润嗓子！',
        },
        fine_dumpling: {
          label: '圣诞现包热饺子',
          giftType: 'koi',
          giftName: '赔罪圣诞热饺子',
          haggle: '大仙居然罚饺子！韭菜鸡蛋还是玉米鲜肉，我全给您端上来！',
          deliverNote: '热腾腾饺子到了，仙家一定要吃饱！',
        },
        fine_rocket: {
          label: '赔罪超级火箭',
          giftType: 'rocket',
          giftName: '赔罪超级火箭',
          haggle: '上来就罚超级火箭？！大仙您这罚款标准比交警队还狠啊！行行行我认栽！',
          deliverNote: '榜一愿赌服输，超级火箭发射赔罪！',
        },
        fine_cake: {
          label: '一对一圣诞小蛋糕',
          giftType: 'cake',
          giftName: '赔罪圣诞小蛋糕',
          haggle: '哈哈罚蛋糕我倒挺乐意的，刚好借花献佛提前给大仙切第一块！',
          deliverNote: '圣诞小蛋糕奉上，请大仙消消气！',
        },
      };
      const f = fineMap[action];
      s.activeViolation = null;
      s.giftsSentCount++;
      this.hooks.reactDaxian('smug', `违规罚款生效：罚谭道友立刻上交【${f.label}】一份！`, 3.4);
      this.hooks.schedule(700, () => {
        if (!this.isMuted()) this.say(f.haggle);
      });
      this.hooks.schedule(1800, () => {
        this.hooks.sendGift('谭道友', f.giftType, f.giftName, f.deliverNote, action === 'fine_rocket' ? 1200 : 620);
        this.hooks.pushViewer(14, `哈哈哈哈大仙一张罚单，榜一乖乖把【${f.label}】交上来了！`);
        if (action === 'fine_dumpling') {
          this.hooks.onDumplingFine?.();
        }
      });
      this.hooks.bumpHeat(15, 780, 220);
      this.recordMoment(`罚谭道友上交${f.label}`);
      this.hooks.onTanActionRecorded?.(action, `罚谭道友上交${f.label}`);
      this.emitState();
      return;
    }

    if (action === 'talisman_seal') {
      const talisman = this.hooks.getLatestTalismanUrl();
      if (!talisman) {
        // Open talisman drawer so player draws one right now to seal Tan!
        this.hooks.reactDaxian('divine', '还没画符呢！本大仙立刻现场执笔，画完直接贴谭道友脑门上！', 3.0);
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
      this.hooks.reactDaxian('smug', '罚谭道友当众宣读深刻检讨！少一个字都不行！', 3.4);
      this.hooks.schedule(900, () => {
        if (this.isMuted()) {
          this.hooks.sendGift('谭道友', 'ingot', '手写检讨元宝', '我还被禁言呢大仙！拿元宝代笔认错！', 350);
          return;
        }
        this.say(`《深刻检讨书》第一条：本人谭道友，深刻认识到行规乃${this.callDaxian()}亲手所立，绝不可拆字、引用或各论各的！`);
      });
      this.hooks.schedule(2400, () => {
        if (!this.isMuted()) {
          this.say(`第二条：今后定当管住嘴……（小声：除非大仙又六选五精准避开小红猪那我实在憋不住😂）`);
          this.hooks.pushViewer(15, '给这份检讨打 59 分，字里行间全是狡辩哈哈哈哈！');
        }
      });
      this.hooks.bumpHeat(14, 700, 210);
      this.recordMoment('逼谭道友当众宣读狡辩版检讨书');
      this.hooks.onTanActionRecorded?.('apology', '罚谭道友当众宣读检讨书');
      this.emitState();
      return;
    }

    if (action === 'new_rule') {
      const rule = (customRuleText || '全场必须尊称大仙，违者交奶茶').trim();
      if (!s.customRules.includes(rule)) {
        s.customRules.push(rule);
      }
      s.activeViolation = null;
      this.hooks.sound('glint');
      this.hooks.addTitle('行规制定者');
      this.hooks.reactDaxian('smug', `本大仙宣布新行规生效：【${rule}】！谁敢试探立刻处置！`, 4.0);
      this.hooks.pushChat({
        sender: '行规公告',
        badge: '新行规',
        badgeType: 'host',
        text: `📜 笑死了大仙亲立新行规：「${rule}」—— 全场即刻执行！`,
      });
      this.hooks.schedule(1100, () => {
        this.hooks.pushViewer(3, `收到大仙！新行规「${rule}」我们立刻遵守！`);
      });
      this.hooks.schedule(2400, () => {
        if (!this.isMuted()) {
          this.say(`等等大仙，那我把「${rule}」倒着念算不算擦边？😂（算了算了圣诞夜不顶风作案，我先老实记小本本！）`);
        }
      });
      this.hooks.bumpHeat(16, 860, 240);
      this.recordMoment(`新立行规「${rule}」`);
      this.hooks.onTanActionRecorded?.('new_rule', `新立行规「${rule}」`);
      this.emitState();
      return;
    }

    if (action === 'forgive') {
      s.forgiveCount++;
      s.activeViolation = null;
      this.hooks.sound('magic');
      this.hooks.reactDaxian('laugh', '行吧，看在圣诞夜的份上姑且饶你一回！下不为例！', 3.0);
      this.hooks.schedule(850, () => {
        if (!this.isMuted()) {
          this.say(`诶？？${this.callDaxian()}今天居然这么大度直接赦免我了？我突然有点良心不安，主动上交一个元宝表忠心！`);
        }
        this.hooks.sendGift('谭道友', 'ingot', '良心发现元宝', '谢谢大仙高抬贵手，这把绝不拆台！', 450);
      });
      this.hooks.bumpHeat(9, 480, 140);
      this.hooks.onTanActionRecorded?.('forgive', '圣诞夜大度饶了谭道友一回');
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
    this.hooks.addTitle('亲笔封印榜一');
    this.hooks.reactDaxian('laugh', '看招！大仙亲笔灵符贴脸封印，看谭道友还怎么嘴硬！', 3.6);
    this.hooks.pushChat({
      sender: '直播间执法',
      badge: '灵符封印',
      badgeType: 'sealed',
      text: `大仙将亲笔黄符啪地贴在了【谭道友】脑门上！（封印生效 50 秒）`,
    });
    this.hooks.schedule(1000, () => {
      if (!this.isMuted()) {
        this.say('哎哟挡我视线了！！而且这张符怎么真的带夸人魔力，我都忍不住想喊大仙天下第一了😂');
      }
      this.hooks.pushViewer(12, '哈哈哈哈亲笔灵符镇压榜一大哥！这画风太抽象太好笑了！');
    });
    this.hooks.bumpHeat(18, 1020, 310);
    this.recordMoment('用亲笔灵符把谭道友贴脸封印');
    this.hooks.onTanActionRecorded?.('talisman_seal', '用亲笔灵符把谭道友贴脸封印');
    this.emitState();
  }

  /** Called every second to handle silent mute protests and natural expiry comebacks! */
  private tickTimers(): void {
    const now = Date.now();
    // Silent protest gifts while Tan is muted!
    if (this.state.mutedUntil > 0) {
      const rem = this.muteRemainingSec();
      if (rem > 0) {
        if (rem <= 23 && this.protestStep === 0) {
          this.protestStep = 1;
          this.state.giftsSentCount++;
          this.hooks.sendGift(
            '谭道友',
            'ingot',
            '禁言抗议元宝',
            '（被禁言说不出话）唔唔唔！！大仙我冤枉啊！！',
            360
          );
          this.hooks.pushViewer(14, '哈哈哈哈谭道友被禁言急得拿礼物弹幕抗议了！');
        } else if (rem <= 11 && this.protestStep === 1) {
          this.protestStep = 2;
          this.state.giftsSentCount++;
          this.hooks.sendGift(
            '谭道友',
            'koi',
            '求放出来锦鲤',
            '还剩十秒……大仙考虑提前解禁一下吗🥺',
            380
          );
        }
      } else {
        // Mute expired naturally!
        this.state.mutedUntil = 0;
        this.protestStep = 0;
        this.hooks.pushChat({
          sender: '直播间执法',
          badge: '禁言结束',
          badgeType: 'system',
          text: `【谭道友】的禁言时间已到，重获发言权！`,
        });
        this.hooks.schedule(700, () => {
          if (this.state.honorificLevel >= 3) {
            this.say(
              `咳咳，${this.callDaxian()}！经过 30 秒深刻闭关，我已全面升级敬语系统，这回绝对挑不出毛病了吧！`
            );
          } else {
            this.say(`哈！我谭道友又回来了！刚才被封嘴 30 秒憋得我差点给大仙写三首打油诗😂`);
          }
        });
        this.emitState();
      }
    }

    // Seal expiry notice
    if (this.state.sealedUntil > 0 && now >= this.state.sealedUntil) {
      this.state.sealedUntil = 0;
      this.hooks.pushChat({
        sender: '直播间执法',
        badge: '封印解除',
        badgeType: 'system',
        text: `【谭道友】脑门上的亲笔灵符缓缓飘落（已被他偷偷折叠珍藏）。`,
      });
      this.emitState();
    }
  }

  /** Handle negated punishment inputs like "不要禁言谭道友，先听听他说什么" without executing punishment! */
  public handleCancelledPunishment(action: TanPunishmentType): void {
    const actionLabel: Partial<Record<TanPunishmentType, string>> = {
      mute: '禁言',
      demote: '撤房管',
      kick_mic: '踢下麦',
      talisman_seal: '贴符封印',
      confiscate: '没收俗钱',
      fine_milktea: '罚奶茶',
      fine_rocket: '罚火箭',
      apology: '罚写检讨',
    };
    const label = actionLabel[action] || '动手处罚';
    this.hooks.reactDaxian('smug', `行吧，先不${label}你，本大仙姑且听听你能说出什么花来！`, 3.0);
    this.hooks.schedule(750, () => {
      if (this.isMuted()) {
        this.hooks.pushViewer(14, '哈哈哈哈大仙都说不罚了，可惜谭道友已经在小黑屋蹲着呢！');
        return;
      }
      if (this.state.activeViolation) {
        this.say(
          `呼——吓我一跳！感谢${this.callDaxian()}刀下留人！我解释一句：${this.state.activeViolation.excuse}`
        );
      } else {
        this.say(
          `谢谢${this.callDaxian()}网开一面没${label}我！我发誓接下来好好当场控，绝不随便拆台！（大概吧😏）`
        );
      }
      this.hooks.pushViewer(0, '哈哈哈哈大仙居然真讲道理，先听谭道友狡辩！');
    });
  }

  /** Build a genuinely personalized Finale recap citing REAL non-zero events from THIS session! */
  public buildSessionRecapLine(): string {
    const m = this.state.memory;
    const parts: string[] = [];
    if (m.daxianHits > 0 && m.daxianMisses > 0) {
      parts.push(`今晚猜中 ${m.daxianHits} 次、整活猜偏 ${m.daxianMisses} 次`);
    } else if (m.daxianHits > 0) {
      parts.push(`今晚神算命中 ${m.daxianHits} 次`);
    } else if (m.daxianMisses > 0) {
      parts.push(`今晚整活翻车 ${m.daxianMisses} 次依然气场拉满`);
    }

    if (m.piggyHistory.some((p) => p.avoidedFive)) {
      parts.push('复刻了史诗级六选五精准避开小红猪');
    } else if (m.piggyHistory.length > 0) {
      parts.push('带大家玩了每日猜猪');
    }

    const punishParts: string[] = [];
    if (this.state.muteCount > 0) punishParts.push(`禁言 ${this.state.muteCount} 次`);
    if (this.state.demoteCount > 0) punishParts.push(`撤房管 ${this.state.demoteCount} 次`);
    if (this.state.talismanSealCount > 0) punishParts.push(`贴符封印 ${this.state.talismanSealCount} 次`);
    if (this.state.kickCount > 0) punishParts.push(`踢下麦 ${this.state.kickCount} 次`);
    if (punishParts.length > 0) {
      parts.push(`还把我${punishParts.join('、')}`);
    }

    const recap = parts.length > 0 ? `我小本本全记着呢——${parts.join('，')}！` : '今晚这气氛简直封神！';
    return `${this.callDaxian()}晚上好！${recap} 替大家算了一整晚，压轴这一卦，${this.callDaxian()}您给自己算一趟圣诞远行吧——咱们真飞过去看看！`;
  }

  private emitState(): void {
    this.hooks.onTanStateChange(structuredClone(this.state));
  }
}
