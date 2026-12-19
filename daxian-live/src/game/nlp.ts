import {
  BickerCulpritCanon,
  FishColorCanon,
  FishFacingCanon,
  FishPostureCanon,
  GiftBoxItemCanon,
  SkepticItemCanon,
  TanActivityCanon,
  TanFacingCanon,
  TanPostureCanon,
  TanPunishmentType,
  WeatherPredictionKind,
} from '../types';

export type UtteranceIntent =
  | 'cancel_punishment'
  | 'punish_tan'
  | 'explicit_skip'
  | 'refusal_or_hangup'
  | 'rematch'
  | 'final_confirm'
  | 'absurd_joke'
  | 'negate_candidate'
  | 'revise_guess'
  | 'probe_question'
  | 'tentative_guess'
  | 'direct_guess'
  | 'chitchat';

export interface ParsedUtterance {
  raw: string;
  intent: UtteranceIntent;
  isQuestion: boolean;
  isChoiceQuestion: boolean;
  isTentative: boolean;
  isRevision: boolean;
  isRevealIntent: boolean;
  isExplicitSkip: boolean;
  isRefusalOrHangup: boolean;
  isAbsurdJoke: boolean;
  isRematchRequest: boolean;
  isNegation: boolean;
  cancelledAction?: TanPunishmentType;
  probes: {
    temp: boolean;
    light: boolean;
    sound: boolean;
    smell: boolean;
    weight: boolean;
    edible: boolean;
    shape: boolean;
    posture: boolean;
    furniture: boolean;
    legMotion: boolean;
    direction: boolean;
    clothes: boolean;
    colorTone: boolean;
    activity: boolean;
    location: boolean;
    timeline: boolean;
    window: boolean;
    trash: boolean;
    roommateAsk: boolean;
    prizePool: boolean;
    clueRequest: boolean;
    environmentExtra: boolean;
  };
  guesses: {
    posture?: FishPostureCanon | TanPostureCanon;
    postureLabel?: string;
    facing?: FishFacingCanon | TanFacingCanon;
    facingLabel?: string;
    color?: FishColorCanon;
    colorLabel?: string;
    freeColorText?: string;
    outfitHint?: string;
    activity?: TanActivityCanon;
    activityLabel?: string;
    item?: SkepticItemCanon;
    itemLabel?: string;
    freeItemText?: string;
    giftItem?: GiftBoxItemCanon;
    giftItemLabel?: string;
    choicePick?: 'A' | 'B' | 'both';
    culprit?: BickerCulpritCanon;
    culpritLabel?: string;
    freeGuessText?: string;
    destination?: string;
    destinationScene?: 'alps_finale' | 'la_sunset' | 'london_lights';
  };
  negatedGuesses: {
    posture?: FishPostureCanon | TanPostureCanon;
    facing?: FishFacingCanon | TanFacingCanon;
    color?: FishColorCanon;
    activity?: TanActivityCanon;
    item?: SkepticItemCanon;
    giftItem?: GiftBoxItemCanon;
    culprit?: BickerCulpritCanon;
    label?: string;
  };
  tanCommand?: {
    action: TanPunishmentType;
    mentionsTan: boolean;
    customRuleText?: string;
  };
  globalIntents: {
    rainStop: boolean;
    rainChaos: boolean;
    weatherPredict?: WeatherPredictionKind;
    namingRule: boolean;
    thankRocket: boolean;
    feeBanter: boolean;
    piggyMention: boolean;
    tanMention: boolean;
    askSurrender: boolean;
    easter0617: boolean;
    cakeMention: boolean;
    treeMention: boolean;
  };
}

const NEGATION_PREFIX =
  /(?:千万别|先不要|先别|不要|不用|不必|别把|别给|别再|别|不许|不能|暂停|取消|算了不|先不|还是别|还是不要|别乱|不是|并非|不像|绝对不是|肯定不是|应该不是|不像是|排除|不算|没必要|不用给)\s*$/;

function isPatternNegated(text: string, pattern: RegExp): boolean {
  const m = pattern.exec(text);
  if (!m || m.index === undefined) return false;
  const before = text.slice(Math.max(0, m.index - 10), m.index);
  return NEGATION_PREFIX.test(before);
}

function matchWithNegation(
  text: string,
  pattern: RegExp
): { matched: boolean; negated: boolean } {
  const m = pattern.exec(text);
  if (!m || m.index === undefined) return { matched: false, negated: false };
  const before = text.slice(Math.max(0, m.index - 10), m.index);
  return { matched: true, negated: NEGATION_PREFIX.test(before) };
}

export const POSTURE_LABELS: Record<FishPostureCanon | TanPostureCanon, string> = {
  crossleg: '盘腿坐着',
  crossed_knee: '翘二郎腿',
  lounging: '窝床躺着',
  leaning: '趴桌/托腮',
  standing: '站着',
  upright: '端正坐着',
};

export const FACING_LABELS: Record<FishFacingCanon | TanFacingCanon, string> = {
  window: '靠窗/背窗',
  lamp: '对着台灯',
  bookshelf: '对着书架',
  monitor: '对着电脑屏幕',
  front: '朝正前方',
  north: '朝正北',
  south: '朝正南',
  east: '朝正东',
  west: '朝正西',
};

export const COLOR_LABELS: Record<FishColorCanon, string> = {
  red: '红色系',
  green: '绿色系',
  white: '浅色/奶白',
  blue: '深蓝/深色',
};

export const ACTIVITY_LABELS: Record<TanActivityCanon, string> = {
  sweet_potato: '吃烤红薯',
  spin_pen: '转笔',
  milk_tea: '喝热奶茶',
  coffee_mug: '端咖啡杯',
  screenshot: '偷截黑图',
};

export const ITEM_LABELS: Record<SkepticItemCanon, string> = {
  coffee_potato: '冰美式+烤红薯',
  mulled_wine: '热红酒',
  luosifen: '螺蛳粉',
  cat_figure: '橘猫手办',
  candy_tin: '薄荷糖铁盒',
  empty: '空的/空气',
};

export const GIFT_ITEM_LABELS: Record<GiftBoxItemCanon, string> = {
  hot_water_bag: '毛绒热水袋',
  mini_cymbal: '迷你铜镲',
  cat_socks: '猫爪厚棉袜',
  brick_pillow: '红砖头抱枕',
  onion_candle: '洋葱香薰蜡烛',
};

export const CULPRIT_LABELS: Record<BickerCulpritCanon, string> = {
  roommate: '室友偷吃',
  self: '自己梦游吃的',
  cat: '窗台野猫顺走',
};

export function isOrdinaryChitchat(rawInput: string): boolean {
  const s = rawInput.trim();
  if (!s) return true;
  if (
    /^(?:你好|嗨|哈+|嘿+|笑死|哈哈+|你是谁|吃饭了吗|圣诞快乐|晚上好|在吗|嗯+|哦+|好呀|好的|行吧|可以|等等|等一下|让我想想|我想想|有点意思|挺好玩|真好玩|再说说|然后呢|继续|说吧|厉害|牛逼|牛啊|好难|真难|难选|别急|慢点|听着呢|你怎么|你刚才|怎么回事|啥情况)[！!。.~～…]*$/.test(
      s
    )
  ) {
    return true;
  }
  return false;
}

const COMMON_FREE_ITEM_REGEX =
  /(果茶|水果茶|奶茶|柠檬茶|绿茶|红茶|花茶|乌龙茶|抹茶|可乐|雪碧|果汁|橙汁|豆浆|牛奶|热可可|热巧克力|热水|冰水|矿泉水|白开水|气泡水|啤酒|香槟|鸡尾酒|酸奶|橘子|砂糖橘|苹果|草莓|香蕉|车厘子|饼干|曲奇|蛋糕|面包|薯片|巧克力|泡面|方便面|饺子|汤圆|烧烤|炸鸡|汉堡|辣条|瓜子|花生|核桃|栗子|烤肠|关东煮|手机|耳机|钥匙|充电宝|口红|护手霜|眼镜|手表|盲盒|积木|扑克|红包|硬币|石头|袜子|围巾|手套|香水|蜡烛|小熊|玩偶|书|笔记本|笔|魔方|暖宝宝|热水袋|抱枕|铜镲)/;

function cleanFreeItemCandidate(text: string): string {
  return text
    .replace(/^(?:一个|一只|一杯|一碗|一盒|一瓶|一包|一罐|一点|半杯|半块|装了|装着|放着|藏着)/, '')
    .replace(/(?:吧|呀|啊|哦|呢|啦|嘛|咯|吧！|！|。|？|\?)+$/, '')
    .trim()
    .slice(0, 12);
}

/**
 * VNext Natural-Language Intent, Revision, Free-Item Extraction & Negation Engine.
 * 100% local, zero external AI calls required.
 */
export function parsePlayerUtterance(rawInput: string): ParsedUtterance {
  const raw = rawInput.trim();
  const lower = raw.toLowerCase();

  // 1. Structural Discourse Markers (carefully distinguishes "还是改回X吧" vs "红还是蓝？")
  const isRevision =
    /(?:不对|改猜|改口|改回|换回|变回|调回|重猜|撤回|换成|改成|改为|换一个|刚才不算|我觉得其实|算了还是|不如还是|还是改|还是换|还是选|还是猜|依然选|应该改成|修正为)/.test(
      raw
    );
  const hasQuestionMark = /[?？]/.test(raw);
  const hasInterrogativeWord =
    /(?:吗|嘛|呢|啥|什么|哪里|在哪|哪儿|哪边|哪个|哪些|几点|几时|何时|多久|怎么|如何|是不是|有没有|可不可以|能不能|请问|到底|查一下|看看有没有|听听|告诉我|说说看|谁的|几个人|重不重|轻不轻|软不软|硬不硬|冷不冷|热不热|香不香|臭不臭|亮不亮|暗不暗|开没开|关没关)/.test(
      raw
    );
  const isChoiceQuestion =
    !isRevision &&
    !/(?:吧|啦|了)[!！。]?$/.test(raw) &&
    /(?:是[^\s，。]{1,7}还是[^\s，。]{1,7}|[^\s，。]{1,6}还是[^\s，。]{1,6}[?？吗呢]?$)/.test(
      raw
    ) &&
    !/(?:还是算了|还是别|还是不|还是吃|还是去|还是来|还是选|还是改|还是猜)/.test(raw);

  const isQuestion = (hasQuestionMark || hasInterrogativeWord || isChoiceQuestion) && !isRevision;

  const isTentative =
    /(?:先猜|我猜|猜是|盲猜|感觉是|我感觉|我觉得|估计|暂定|大概|像是|应该是|可能是|试试看|猜一下|猜测|蒙一个|蒙是)/.test(
      raw
    );
  const isRevealIntent =
    /(?:揭晓|开镜头|关磨砂|亮答案|拍板|锁定答案|公布答案|开盖|打开看|就这个答案|就这个了|确定答案|最终答案|最终确认|定案|宣判|揭开谜底|拆盒|拆箱)/.test(
      raw
    );
  const isFinalAssert =
    /(?:我断定|我宣布|真凶就是|凶手就是|肯定是|绝对是|一定是|铁定是|就是这个)/.test(raw) &&
    !isQuestion;
  const isRematchRequest = /(?:加赛|再来一局|再来一把|重来一局|不服再来|再猜一次|再来一次)/.test(raw);
  const isAbsurdJoke =
    /(?:倒立|火星|外星|奥特曼|飞天|修仙|御剑|猪精|洗头|劈叉|隐身|吞剑|变身|宇宙|开飞机|骑恐龙|搓螺旋丸|念咒飞升)/.test(
      raw
    );

  // Separate explicit skip (defers without fabricating a miss!) vs full hangup
  const isExplicitSkip =
    /(?:放弃本题|跳过本题|跳过这题|这题不算|这题跳过|不猜了|不猜这题|懒得算|放弃这题|算了跳过)/.test(raw) &&
    !isPatternNegated(raw, /(?:放弃|跳过|不算)/);

  const isRefusalOrHangup =
    !isExplicitSkip &&
    /(?:不给算|拒算|挂麦|下麦吧|下一位|换下一位|滚下麦|挂断连麦)/.test(raw) &&
    !isPatternNegated(raw, /(?:挂麦|下麦|拒算)/);

  // 2. Check Punishment Commands WITH Negation Protection
  const mentionsTan = /(?:谭|道友|榜一|场控|房管|小谭)/.test(raw);
  const punishSpecs: Array<{ action: TanPunishmentType; regex: RegExp }> = [
    { action: 'unmute', regex: /(?:解禁|放出|解除禁言|放你出来|取消禁言)/ },
    { action: 'mute', regex: /(?:禁言|闭嘴吧|捂嘴|关小黑屋|封嘴)/ },
    { action: 'restore_mod', regex: /(?:恢复房管|还你房管|重新当房管)/ },
    { action: 'demote', regex: /(?:撤.*房管|取消房管|剥夺房管|降为平民|撸了房管|撸掉房管)/ },
    { action: 'kick_mic', regex: /(?:踢下麦|踢出去|踹下麦|拉下麦)/ },
    { action: 'confiscate', regex: /(?:没收俗钱|充公|把元宝交出来|没收元宝)/ },
    { action: 'fine_milktea', regex: /(?:罚.*奶茶|交奶茶|请喝奶茶)/ },
    { action: 'fine_dumpling', regex: /(?:罚.*饺子|交饺子|请吃饺子)/ },
    { action: 'fine_rocket', regex: /(?:罚.*火箭|刷火箭赎罪)/ },
    { action: 'fine_cake', regex: /(?:罚.*蛋糕|交蛋糕)/ },
    { action: 'apology', regex: /(?:写检讨|罚检讨|公开检讨|写道歉信)/ },
    { action: 'talisman_seal', regex: /(?:贴符|封印|镇住谭|糊.*一脸符|糊脑门)/ },
    { action: 'forgive', regex: /(?:原谅你|饶了你|赦免|放过你|饶他一回)/ },
  ];

  let tanCommand: ParsedUtterance['tanCommand'];
  let cancelledAction: TanPunishmentType | undefined;

  const ruleMatch = raw.match(/(?:新行规|立个行规|定个行规|宣布行规|以后规定)[：:：\s]*(.+)/);
  if (
    ruleMatch &&
    ruleMatch[1]?.trim().length >= 2 &&
    !isPatternNegated(raw, /(?:新行规|立个行规|定个行规)/)
  ) {
    tanCommand = {
      action: 'new_rule',
      mentionsTan: true,
      customRuleText: ruleMatch[1].trim().slice(0, 26),
    };
  } else {
    for (const spec of punishSpecs) {
      const res = matchWithNegation(raw, spec.regex);
      if (res.matched) {
        if (res.negated) {
          cancelledAction = spec.action;
        } else if (!/(?:要不要|该不该|是不是该|能不能)/.test(raw)) {
          tanCommand = { action: spec.action, mentionsTan };
        }
        break;
      }
    }
  }

  // 3. Rich Multi-Dimensional Attribute Probes
  const probes = {
    temp: /(?:冷|热|暖|冰|烫|凉|温度|空调|暖气|温热|常温|暖烘烘|冷不冷|热不热)/.test(raw),
    light: /(?:亮|暗|光|灯|太阳|黑|阴影|台灯|屏幕光|光线|采光|反光|背景|窗外)/.test(raw),
    sound: /(?:声|响|听|晃|敲|动静|安静|嘎吱|吵|音乐|咔哒|哗啦|摇一下|摇起来)/.test(raw),
    smell: /(?:味|闻|香|臭|甜|辣|酒气|气味|橘子味|柑橘|香水|酸|护手霜)/.test(raw),
    weight: /(?:重|轻|沉|满|晃起来|分量|多重|轻重|实心|空心|重不重|轻不轻|压手)/.test(raw),
    edible: /(?:能吃|能喝|吃的|喝的|食物|饮料|液体|固体|液体还是固体|吃喝|零食)/.test(raw),
    shape: /(?:形状|摸起来|手感|软不软|硬不硬|方的|圆的|长条|大小|多沉|包装|盒子长啥样)/.test(raw),
    posture: /(?:姿势|坐着|站着|躺着|趴着|腿|靠着|沙发|床上|桌子|椅子|蹲|蜷|舒服|托腮)/.test(raw) && isQuestion,
    furniture: /(?:床|被窝|抱枕|沙发|椅子|电竞椅|桌子|书桌|地上|地板|窗边|软不软|硬不硬)/.test(raw) && isQuestion,
    legMotion: /(?:抖脚|抖腿|脚在动|腿交叠|盘着|跷着|翘着|脚放哪|双脚|腿直|脚)/.test(raw) && isQuestion,
    direction: /(?:朝哪|面向|方向|面朝|东|南|西|北|窗户|台灯|屏幕|书架|显示器|正前方|背对|面对|左边|右边|背后)/.test(raw) && isQuestion,
    clothes: /(?:穿啥|穿什么|衣服|颜色|毛衣|睡衣|卫衣|外套|厚不厚|浅色|深色|袖子|拉链|领子|材质|图案|印花)/.test(raw) && isQuestion,
    colorTone: /(?:浅色|深色|亮色|暗色|暖色|冷色|鲜艳|素色|色调|色系)/.test(raw) && isQuestion,
    activity: /(?:干嘛|做什么|手里|拿着|吃啥|喝啥|玩啥|在干什么|偷干|手在)/.test(raw) && isQuestion,
    location: /(?:放哪|放在哪|在哪|哪里|哪儿|盘子|桌角|位置|原来在)/.test(raw),
    timeline: /(?:什么时候|几点|昨晚|半夜|回来|时间|睡着|睡了|几时)/.test(raw),
    window: /(?:窗户|阳台|纱窗|开了吗|关着|窗台|脚印|缝|进风|外面|猫毛)/.test(raw),
    trash: /(?:垃圾桶|果皮|橘子皮|皮呢|抽屉|床边|地上有没有)/.test(raw),
    roommateAsk: /(?:室友|物理课代表).*(?:干嘛|在哪|回来|几点|说啥|口渴|闻|抽屉|证明|不在场|怎么说|解释|辩解)/.test(raw),
    prizePool: /(?:有哪些奖|有什么奖|奖品|奖项|抽什么|抽啥|都有啥|一等奖|特等奖.*啥|特等奖.*什么|什么奖品|都有什么奖)/.test(raw),
    clueRequest: /(?:线索|提示|透露|暗示|套话|给点|再说说|问一下|细说|查一查)/.test(raw),
    environmentExtra: /(?:屋里|房间|卧室|客厅|书房|旁边|桌上|手里|心情|天气|手机|电脑|耳机|猫|宠物)/.test(raw) && isQuestion,
  };

  // Distinguish genuine attribute probe questions ("铁盒重不重？", "红还是蓝？", "室友几点回的？")
  // from tentative yes/no guesses ("是白色吗？", "我猜是热红酒？")!
  const isPureAttributeQuestion =
    isChoiceQuestion ||
    (isQuestion &&
      !isTentative &&
      (probes.weight ||
        probes.sound ||
        probes.smell ||
        probes.temp ||
        probes.edible ||
        probes.shape ||
        probes.location ||
        probes.timeline ||
        probes.window ||
        probes.trash ||
        probes.roommateAsk ||
        probes.prizePool ||
        probes.clueRequest));

  // 4. Synonym-Normalized Canonical Guesses WITH Negation & Choice-Question Protection
  const guesses: ParsedUtterance['guesses'] = {};
  const negatedGuesses: ParsedUtterance['negatedGuesses'] = {};

  if (!isChoiceQuestion) {
    // 4a. Posture synonyms
    const postureRules: Array<{ canon: FishPostureCanon | TanPostureCanon; regex: RegExp; customLabel?: string }> = [
      { canon: 'lounging', regex: /(?:窝在床上|床上躺|躺着|半躺|赖床|靠床|靠抱枕|窝床|被窝里|躺床上|斜躺)/ },
      { canon: 'crossed_knee', regex: /(?:二郎腿|翘腿|跷腿|翘着腿|抖脚|抖腿|交叠|架着腿)/ },
      { canon: 'leaning', regex: /(?:趴着|趴桌|趴在|伏案|托腮|撑着下巴|坐在桌子旁|坐桌旁|桌前坐|趴书桌|趴桌前|靠桌)/ },
      { canon: 'upright', regex: /(?:端正|端端正正|坐得端正|乖乖坐|坐直|老老实实坐|正坐|挺直坐)/ },
      { canon: 'crossleg', regex: /(?:盘腿|盘着|盘坐|盘膝|窝沙发|窝在沙发|缩在沙发|缩在转椅|缩在椅子)/ },
      { canon: 'standing', regex: /(?:站着|站起来|站窗边|立着|插兜站|罚站|站立|^站$)/ },
      { canon: 'crossleg', regex: /(?:坐着|坐在|坐那|桌前|书桌前|椅子上|沙发上|窝着|^坐$)/, customLabel: '坐着' },
    ];
    for (const r of postureRules) {
      const res = matchWithNegation(raw, r.regex);
      if (res.matched) {
        if (res.negated) {
          negatedGuesses.posture = r.canon;
          negatedGuesses.label = r.customLabel || POSTURE_LABELS[r.canon];
        } else if (!guesses.posture && !isPureAttributeQuestion) {
          guesses.posture = r.canon;
          guesses.postureLabel = r.customLabel || POSTURE_LABELS[r.canon];
        }
      }
    }

    // 4b. Direction / Facing synonyms (including Tan study bookshelf/monitor!)
    const facingRules: Array<{ canon: FishFacingCanon | TanFacingCanon; regex: RegExp }> = [
      { canon: 'bookshelf', regex: /(?:书架|书柜|对着书|朝书架|向书架)/ },
      { canon: 'monitor', regex: /(?:显示器|电脑屏幕|正对电脑|对着电脑|面对电脑|看屏幕|对着屏幕)/ },
      { canon: 'front', regex: /(?:正前方|朝前|向前|面对镜头|面向镜头|对着镜头|直视前方|面对手机)/ },
      { canon: 'north', regex: /(?:朝北|向北|正北|北边|北方|面北|往北|背南)/ },
      { canon: 'south', regex: /(?:朝南|向南|正南|南边|南方|面南|往南|背北)/ },
      { canon: 'east', regex: /(?:朝东|向东|正东|东边|东方|面东|往东|背西)/ },
      { canon: 'west', regex: /(?:朝西|向西|正西|西边|西方|面西|往西|背东)/ },
      { canon: 'window', regex: /(?:背窗|背对窗|靠窗|窗边|对着窗|朝窗|面对窗|向窗)/ },
      { canon: 'lamp', regex: /(?:台灯|对灯|朝灯|面对灯|暖黄灯|对着光|面向灯|暖灯)/ },
    ];
    for (const r of facingRules) {
      const res = matchWithNegation(raw, r.regex);
      if (res.matched) {
        if (res.negated) {
          negatedGuesses.facing = r.canon;
          negatedGuesses.label = FACING_LABELS[r.canon];
        } else if (!guesses.facing && !isPureAttributeQuestion) {
          guesses.facing = r.canon;
          guesses.facingLabel = FACING_LABELS[r.canon];
        }
      }
    }

    // 4c. Color & Outfit synonyms
    const colorRules: Array<{ canon: FishColorCanon; regex: RegExp }> = [
      { canon: 'red', regex: /(?:大红|圣诞红|酒红|红色|红毛衣|穿红|赤色|深红|绯红|喜庆红|红的)/ },
      { canon: 'green', regex: /(?:荧光绿|浅绿|绿色|绿睡衣|穿绿|青色|草绿|亮绿|翠绿|绿的)/ },
      { canon: 'white', regex: /(?:奶白|米白|白色|白卫衣|穿白|浅色|淡色|素色|奶油色|浅灰|浅白|白睡衣|白的)/ },
      { canon: 'blue', regex: /(?:深蓝|藏蓝|蓝色|蓝外套|穿蓝|牛仔蓝|藏青|海军蓝|深色外套|深色系|蓝的|深色)/ },
    ];
    for (const r of colorRules) {
      const res = matchWithNegation(raw, r.regex);
      if (res.matched) {
        if (res.negated) {
          negatedGuesses.color = r.canon;
          negatedGuesses.label = COLOR_LABELS[r.canon];
        } else if (!guesses.color && !isPureAttributeQuestion) {
          guesses.color = r.canon;
          guesses.colorLabel = COLOR_LABELS[r.canon];
        }
      }
    }
    if (!guesses.color && !isQuestion) {
      const shortBareColor = raw.match(/^(?:我猜|先猜|那|改猜|换成|是|穿)?(红|绿|白|蓝)(?:吧|哦|啊|吗)?$/);
      if (shortBareColor) {
        const cMap: Record<string, FishColorCanon> = { 红: 'red', 绿: 'green', 白: 'white', 蓝: 'blue' };
        const canon = cMap[shortBareColor[1]];
        if (canon) {
          guesses.color = canon;
          guesses.colorLabel = COLOR_LABELS[canon];
        }
      } else {
        const unscriptedCol = raw.match(/(黄色|粉红色|粉色|黑色|紫色|灰色|棕色|咖色|橙色|橘色|米色|驼色)/);
        if (unscriptedCol && !isPatternNegated(raw, /(黄色|粉红色|粉色|黑色|紫色|灰色|棕色|咖色|橙色|橘色|米色|驼色)/)) {
          guesses.freeColorText = unscriptedCol[1];
        }
      }
    }

    // 4d. Tan secret activity synonyms (including coffee_mug!)
    const activityRules: Array<{ canon: TanActivityCanon; regex: RegExp }> = [
      { canon: 'sweet_potato', regex: /(?:红薯|地瓜|烤番薯|烤红薯|啃番薯)/ },
      { canon: 'spin_pen', regex: /(?:转笔|签字笔|圆珠笔|玩笔|转签字笔|黑笔)/ },
      { canon: 'milk_tea', regex: /(?:奶茶|热奶茶|珍珠奶茶|喝奶茶)/ },
      { canon: 'coffee_mug', regex: /(?:咖啡|马克杯|喝咖啡|端杯|端着杯|陶瓷杯|咖啡杯)/ },
      { canon: 'screenshot', regex: /(?:截图|截屏|黑图|偷拍|录屏|截大仙)/ },
    ];
    for (const r of activityRules) {
      const res = matchWithNegation(raw, r.regex);
      if (res.matched) {
        if (res.negated) {
          negatedGuesses.activity = r.canon;
          negatedGuesses.label = ACTIVITY_LABELS[r.canon];
        } else if (!guesses.activity && !isPureAttributeQuestion) {
          guesses.activity = r.canon;
          guesses.activityLabel = ACTIVITY_LABELS[r.canon];
        }
      }
    }

    // 4e. Skeptic hidden object synonyms (tightened candy_tin so "铁盒重不重?" never misfires!)
    const itemRules: Array<{ canon: SkepticItemCanon; regex: RegExp }> = [
      { canon: 'coffee_potato', regex: /(?:咖啡|美式|拿铁|冰美式|红薯|地瓜)/ },
      { canon: 'mulled_wine', regex: /(?:热红酒|红酒|葡萄酒|肉桂|热酒|果酒)/ },
      { canon: 'luosifen', regex: /(?:螺蛳粉|酸笋|米粉|嗦粉|臭粉)/ },
      { canon: 'cat_figure', regex: /(?:橘猫|手办|玩偶|公仔|摆件|小猫模型|盲盒猫)/ },
      { canon: 'candy_tin', regex: /(?:薄荷糖|糖果|糖盒|铁盒糖|薄荷铁盒|薄荷味糖|小零食)/ },
      { canon: 'empty', regex: /(?:空的|空杯|空盒|空气|啥也没有|什么都没|没装东西|西北风)/ },
    ];
    for (const r of itemRules) {
      const res = matchWithNegation(raw, r.regex);
      if (res.matched) {
        if (res.negated) {
          negatedGuesses.item = r.canon;
          negatedGuesses.label = ITEM_LABELS[r.canon];
        } else if (!guesses.item && !isPureAttributeQuestion) {
          guesses.item = r.canon;
          guesses.itemLabel = ITEM_LABELS[r.canon];
        }
      }
    }

    // 4e2. Quirky Gift Box side-caller canonical items
    const giftRules: Array<{ canon: GiftBoxItemCanon; regex: RegExp }> = [
      { canon: 'hot_water_bag', regex: /(?:热水袋|暖水袋|暖手宝|招财猫热水袋|灌热水)/ },
      { canon: 'mini_cymbal', regex: /(?:铜镲|小锣|锣|镲|乐器|敲锣|铙钹)/ },
      { canon: 'cat_socks', regex: /(?:猫爪袜|棉袜|袜子|厚袜|长筒袜)/ },
      { canon: 'brick_pillow', regex: /(?:砖头|板砖|抱枕|红砖|砖块枕|靠枕)/ },
      { canon: 'onion_candle', regex: /(?:洋葱|香薰|蜡烛|香薰蜡烛|紫洋葱)/ },
    ];
    for (const r of giftRules) {
      const res = matchWithNegation(raw, r.regex);
      if (res.matched) {
        if (res.negated) {
          negatedGuesses.giftItem = r.canon;
          negatedGuesses.label = GIFT_ITEM_LABELS[r.canon];
        } else if (!guesses.giftItem && !isPureAttributeQuestion) {
          guesses.giftItem = r.canon;
          guesses.giftItemLabel = GIFT_ITEM_LABELS[r.canon];
        }
      }
    }

    // 4e3. Choice Divine side-caller generic A / B / both picks
    if (!isQuestion) {
      if (/(?:全都要|都要|小孩子才做选择|两个都|一起|全都)/.test(raw)) {
        guesses.choicePick = 'both';
      } else if (/(?:选一|第一个|前者|选a|选A|方案一|第一个吧)/.test(raw)) {
        guesses.choicePick = 'A';
      } else if (/(?:选二|第二个|后者|选b|选B|方案二|第二个吧)/.test(raw)) {
        guesses.choicePick = 'B';
      }
    }

    if (!guesses.item && !guesses.giftItem && !isQuestion) {
      const explicitItemMatch = raw.match(
        /(?:我猜是|先猜是|盲猜是|猜是|我猜|先猜|盲猜|里面是|装的是|盒子里是|杯子里是|应该是|我觉得是|感觉是|估计是|一定是|肯定是|大概是|蒙是|改猜|换成)[\s：:]*([^\s，。！？?!,]{1,14})/
      );
      const commonItemMatch = raw.match(COMMON_FREE_ITEM_REGEX);
      if (
        explicitItemMatch &&
        !guesses.posture &&
        !guesses.facing &&
        !guesses.color &&
        !guesses.freeColorText &&
        !guesses.activity
      ) {
        const cleaned = cleanFreeItemCandidate(explicitItemMatch[1]);
        if (cleaned.length >= 1 && !/^(?:室友|自己|野猫|猫|你|他|她|我)$/.test(cleaned)) {
          guesses.freeItemText = cleaned;
        }
      } else if (commonItemMatch && !isPatternNegated(raw, COMMON_FREE_ITEM_REGEX)) {
        guesses.freeItemText = commonItemMatch[1];
      }
    }

    // 4f. Bicker culprit synonyms (supports bare "猫", while keeping questions pure probes!)
    const culpritMatches: Array<{ canon: BickerCulpritCanon; negated: boolean }> = [];
    const culpritRules: Array<{ canon: BickerCulpritCanon; regex: RegExp }> = [
      { canon: 'roommate', regex: /(?:室友|物理课代表|他偷|就是他偷|舍友)/ },
      { canon: 'self', regex: /(?:你自己|自己吃|梦游|你偷吃|你忘|迷糊吃|自导自演|小王自己|^自己$)/ },
      { canon: 'cat', regex: /(?:野猫|橘猫|流浪猫|胖猫|三花猫|窗台猫|窗外.*猫|猫叼|猫偷|小猫顺|猫吃|那只猫|是猫|^猫$)/ },
    ];
    for (const r of culpritRules) {
      const res = matchWithNegation(raw, r.regex);
      if (res.matched) {
        culpritMatches.push({ canon: r.canon, negated: res.negated });
      }
    }
    const positiveCulprits = culpritMatches.filter((m) => !m.negated);
    const negativeCulprits = culpritMatches.filter((m) => m.negated);
    if (negativeCulprits.length > 0 && positiveCulprits.length === 0) {
      negatedGuesses.culprit = negativeCulprits[0].canon;
      negatedGuesses.label = CULPRIT_LABELS[negativeCulprits[0].canon];
    } else if (
      positiveCulprits.length === 1 &&
      !isPureAttributeQuestion &&
      (!isQuestion || isTentative || /^(?:是不是|是)/.test(raw))
    ) {
      guesses.culprit = positiveCulprits[0].canon;
      guesses.culpritLabel = CULPRIT_LABELS[positiveCulprits[0].canon];
    }
  }

  const outfitMatch = raw.match(/(睡衣|毛衣|卫衣|外套|居家服|棉服|羽绒服)/);
  if (outfitMatch) {
    guesses.outfitHint = outfitMatch[1];
  }

  // 4g. Travel destinations
  if (!isChoiceQuestion) {
    if (/(?:瑞士|阿尔卑斯|雪山|小镇)/.test(raw)) {
      guesses.destination = '瑞士 · 阿尔卑斯山';
      guesses.destinationScene = 'alps_finale';
    } else if (/(?:洛杉矶|加州|圣莫尼卡|la\b)/.test(lower)) {
      guesses.destination = '洛杉矶 · 落日晚风';
      guesses.destinationScene = 'la_sunset';
    } else if (/(?:伦敦|英国|大本钟|london)/.test(lower)) {
      guesses.destination = '伦敦 · 星夜灯火';
      guesses.destinationScene = 'london_lights';
    } else if (/(?:都去|全去|小孩子才做选择|环球)/.test(raw)) {
      guesses.destination = '洛杉矶→伦敦→瑞士→阿尔卑斯圣诞线';
      guesses.destinationScene = 'alps_finale';
    }
  }

  // Fallback short declarative free-guess capture so user's words are never silently thrown away!
  if (
    !isQuestion &&
    !isRevealIntent &&
    !tanCommand &&
    !guesses.posture &&
    !guesses.facing &&
    !guesses.color &&
    !guesses.freeColorText &&
    !guesses.activity &&
    !guesses.item &&
    !guesses.freeItemText &&
    !guesses.giftItem &&
    !guesses.choicePick &&
    !guesses.culprit &&
    !guesses.destination &&
    /^(?:我猜|猜|先猜|盲猜|估计|大概|肯定|一定|应该|我觉得|那|穿)/.test(raw) &&
    raw.length <= 16
  ) {
    guesses.freeGuessText = raw.replace(/^(?:我猜是?|先猜是?|盲猜是?|猜是?|大概是?|肯定是?|一定是?|应该是?|我觉得是?|那是?)/, '').trim() || raw;
  }

  // 5. Global Intents & Weather Prediction
  const rainStop = /(?:雨停|停雨|雨会停|雨马上停|不下了|转雪|下雪|天晴|放晴)/.test(raw);
  const rainChaos = /(?:越下越大|暴雨|打雷|下猪雨|冰雹|电闪雷鸣)/.test(raw);
  let weatherPredict: WeatherPredictionKind | undefined;
  if (rainStop) weatherPredict = 'stop_snow';
  else if (rainChaos) weatherPredict = 'chaos_thunder';
  else if (/(?:继续下|不会停|下整晚|一直下雨)/.test(raw)) weatherPredict = 'heavier_rain';

  const globalIntents: ParsedUtterance['globalIntents'] = {
    rainStop,
    rainChaos,
    weatherPredict,
    namingRule: /(?:行规|只能我叫|不许叫我道友|谁定的)/.test(raw) && !cancelledAction,
    thankRocket: /(?:谢谢火箭|感谢.*火箭|谢谢老铁|感谢老铁|感谢榜一|感谢.*大哥)/.test(raw),
    feeBanter: /(?:俗钱|拿走拿走|不要钱|仙家.*吃饭|大仙.*吃饭|收费牌|翻牌|莫着俗钱|莫拿俗钱)/.test(raw),
    piggyMention: /(?:小红猪|柠檬猪|猜猪|每日猜猪)/.test(raw),
    tanMention: mentionsTan,
    askSurrender: /(?:服不服|服了吗|服没服|服气|认输|怕不怕|服不|跪不跪|服了没|服了没有)/.test(raw),
    easter0617: /(?:0617|(?<!\d)617(?!\d)|六一七|六月十七|6月17)/.test(raw),
    cakeMention: /(?:切蛋糕|吃蛋糕|圣诞蛋糕|一对一吃蛋糕)/.test(raw),
    treeMention: /(?:圣诞树|扶正|扶起来|撞歪)/.test(raw),
  };

  // 6. Determine Primary Utterance Intent cleanly!
  const hasAnyPositiveGuess = Boolean(
    guesses.posture ||
      guesses.facing ||
      guesses.color ||
      guesses.freeColorText ||
      guesses.activity ||
      guesses.item ||
      guesses.freeItemText ||
      guesses.giftItem ||
      guesses.choicePick ||
      guesses.culprit ||
      guesses.freeGuessText ||
      guesses.destination
  );
  const hasAnyNegatedGuess = Boolean(
    negatedGuesses.posture ||
      negatedGuesses.facing ||
      negatedGuesses.color ||
      negatedGuesses.activity ||
      negatedGuesses.item ||
      negatedGuesses.giftItem ||
      negatedGuesses.culprit
  );
  const hasAnyProbe = Object.values(probes).some(Boolean);
  const isNegation = Boolean(cancelledAction || hasAnyNegatedGuess);

  let intent: UtteranceIntent = 'chitchat';
  if (cancelledAction) {
    intent = 'cancel_punishment';
  } else if (tanCommand) {
    intent = 'punish_tan';
  } else if (isExplicitSkip) {
    intent = 'explicit_skip';
  } else if (isRefusalOrHangup) {
    intent = 'refusal_or_hangup';
  } else if (isRematchRequest) {
    intent = 'rematch';
  } else if (isRevealIntent) {
    intent = 'final_confirm';
  } else if (isAbsurdJoke) {
    intent = 'absurd_joke';
  } else if (isRevision && hasAnyPositiveGuess) {
    intent = 'revise_guess';
  } else if (isPureAttributeQuestion) {
    intent = 'probe_question';
  } else if (isQuestion) {
    intent = hasAnyPositiveGuess && (isTentative || /^(?:是不是|是)/.test(raw)) ? 'tentative_guess' : 'probe_question';
  } else if (hasAnyNegatedGuess && !hasAnyPositiveGuess) {
    intent = 'negate_candidate';
  } else if (isFinalAssert && hasAnyPositiveGuess) {
    intent = 'final_confirm';
  } else if (isTentative && hasAnyPositiveGuess) {
    intent = 'tentative_guess';
  } else if (hasAnyPositiveGuess) {
    intent = 'direct_guess';
  } else if (hasAnyProbe) {
    intent = 'probe_question';
  }

  return {
    raw,
    intent,
    isQuestion,
    isChoiceQuestion,
    isTentative,
    isRevision,
    isRevealIntent,
    isExplicitSkip,
    isRefusalOrHangup,
    isAbsurdJoke,
    isRematchRequest,
    isNegation,
    cancelledAction,
    probes,
    guesses,
    negatedGuesses,
    tanCommand,
    globalIntents,
  };
}

/**
 * Helper for skeptic dark-box: detects short unscripted declarative item guesses
 * (e.g. "抹茶蛋糕", "烤板栗", "保温杯") that weren't in the static dictionary.
 */
export function extractUnscriptedItemGuess(rawInput: string, parsed: ParsedUtterance): string | null {
  if (parsed.guesses.freeItemText) return parsed.guesses.freeItemText;
  if (
    parsed.isQuestion ||
    parsed.isExplicitSkip ||
    parsed.isRefusalOrHangup ||
    parsed.isRevealIntent ||
    parsed.isNegation
  ) {
    return null;
  }
  const raw = rawInput.trim();
  if (/^(?:哈哈|笑死|你好|嗨|在吗|嗯|哦|好|行|对|是的|不是|别急|等等|等下|厉害|牛|离谱|服了|可以|加油|试试|随便|不知道|猜不出|算了)/.test(raw)) {
    return null;
  }
  const stripped = cleanFreeItemCandidate(
    raw.replace(/^(?:那|嗯|emmm|我觉得|我感觉|我猜|猜|是|里面|盒子里|应该|大概|可能)[\s，,]*/g, '')
  );
  if (stripped.length >= 2 && stripped.length <= 10 && !/[?？吗呢谁怎哪]/.test(stripped)) {
    return stripped;
  }
  return null;
}
