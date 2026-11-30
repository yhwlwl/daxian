import { TanPunishmentType } from '../types';

export interface ParsedUtterance {
  raw: string;
  isQuestion: boolean;
  isRevision: boolean;
  isRevealIntent: boolean;
  isRefusalOrHangup: boolean;
  isAbsurdJoke: boolean;
  isRematchRequest: boolean;
  // Multi-question attribute probes (supports asking multiple things in one sentence!)
  probes: {
    temp: boolean;
    light: boolean;
    sound: boolean;
    smell: boolean;
    weight: boolean;
    posture: boolean;
    direction: boolean;
    clothes: boolean;
    activity: boolean;
    clueRequest: boolean;
  };
  // Semantic canonical guess extraction (synonym-normalized!)
  guesses: {
    posture?: 'crossleg' | 'crossed_knee' | 'leaning' | 'standing';
    facing?: 'north' | 'south' | 'east' | 'west' | 'window' | 'lamp';
    color?: 'red' | 'green' | 'white' | 'blue';
    activity?: 'sweet_potato' | 'spin_pen' | 'milk_tea' | 'screenshot';
    item?: 'coffee_potato' | 'mulled_wine' | 'luosifen' | 'cat_figure' | 'candy_tin' | 'empty';
    culprit?: 'roommate' | 'self' | 'cat';
    destination?: string;
    destinationScene?: 'alps_finale' | 'la_sunset' | 'london_lights';
  };
  // Direct free-text punishment / rule commands toward Tan Daoyou!
  tanCommand?: {
    action: TanPunishmentType;
    customRuleText?: string;
  };
  // Global live intents
  globalIntents: {
    rainStop: boolean;
    rainChaos: boolean;
    namingRule: boolean;
    thankRocket: boolean;
    feeBanter: boolean;
    piggyMention: boolean;
    tanMention: boolean;
  };
}

/**
 * Rich Chinese Natural-Language & Synonym Parser for Live Broadcast Free-Text Play.
 * Supports synonyms, multi-question sentences, guess revision ("改猜..."), absurd improv,
 * and direct free-text punishments against Tan Daoyou — 100% local & offline!
 */
export function parsePlayerUtterance(rawInput: string): ParsedUtterance {
  const raw = rawInput.trim();
  const lower = raw.toLowerCase();

  const isQuestion = /[?？]|吗|嘛|呢|啥|什么|是不是|有没有|哪|几|怎么/.test(raw);
  const isRevision = /不对|改猜|改口|重猜|撤回|算了还是|换一个|刚才不算|我觉得其实/.test(raw);
  const isRevealIntent = /揭晓|开镜头|关磨砂|亮答案|拍板|锁定答案|公布|开盖|打开看/.test(raw);
  const isRefusalOrHangup = /不给算|拒算|下麦|挂麦|下一个|下一位|不算了|滚下麦|换人/.test(raw);
  const isRematchRequest = /加赛|再来一局|再来一把|重来|不服|再猜/.test(raw);
  const isAbsurdJoke = /倒立|火星|外星|奥特曼|披着|飞天|修仙|御剑|猪精|洗头|劈叉|隐身|吞剑|变身/.test(raw);

  const probes = {
    temp: /冷|热|暖|冰|烫|凉|温度|空调|暖气/.test(raw),
    light: /亮|暗|光|灯|太阳|黑|阴影|窗户/.test(raw),
    sound: /声|响|听|晃|敲|动静|安静|嘎吱|吵/.test(raw),
    smell: /味|闻|香|臭|甜|辣|酒气|气味/.test(raw),
    weight: /重|轻|沉|满|晃起来|分量/.test(raw),
    posture: /姿势|坐着|站着|躺|趴|腿/.test(raw) && isQuestion,
    direction: /朝哪|面向|方向|东|南|西|北|窗户|台灯/.test(raw) && isQuestion,
    clothes: /穿啥|衣服|颜色|毛衣|睡衣|卫衣/.test(raw) && isQuestion,
    activity: /干嘛|做什么|手里|拿着|吃啥|喝啥/.test(raw) && isQuestion,
    clueRequest: /线索|提示|透露|暗示|套话|给点|说说/.test(raw),
  };

  // --- Synonym-Normalized Canonical Guess Extraction ---
  const guesses: ParsedUtterance['guesses'] = {};

  // Posture synonyms
  if (/盘腿|盘着|盘坐|盘膝|窝沙发|瘫在|盘在/.test(raw)) {
    guesses.posture = 'crossleg';
  } else if (/二郎腿|翘腿|跷腿|翘着|抖脚|抖腿|交叠/.test(raw)) {
    guesses.posture = 'crossed_knee';
  } else if (/趴着|趴桌|趴在|伏案|托腮|撑着下巴|低头趴/.test(raw)) {
    guesses.posture = 'leaning';
  } else if (/站着|站起来|站窗边|立着|插兜站/.test(raw)) {
    guesses.posture = 'standing';
  }

  // Direction / Facing synonyms (handles "朝北" / "面对北边" / "面向正北" / "靠北" etc.)
  if (/朝北|向北|正北|北边|北方|面北|往北|背南/.test(raw)) {
    guesses.facing = 'north';
  } else if (/朝南|向南|正南|南边|南方|面南|往南|背北/.test(raw)) {
    guesses.facing = 'south';
  } else if (/朝东|向东|正东|东边|东方|面东|往东/.test(raw)) {
    guesses.facing = 'east';
  } else if (/朝西|向西|正西|西边|西方|面西|往西/.test(raw)) {
    guesses.facing = 'west';
  } else if (/背窗|背对窗|靠窗|窗边|对着窗|朝窗|窗户/.test(raw)) {
    guesses.facing = 'window';
  } else if (/台灯|对灯|朝灯|面对灯|暖黄灯|对着光|面向灯/.test(raw)) {
    guesses.facing = 'lamp';
  }

  // Color synonyms
  if (/大红|圣诞红|酒红|红色|红毛衣|穿红|赤色/.test(raw)) {
    guesses.color = 'red';
  } else if (/荧光绿|绿色|绿睡衣|穿绿|青色|草绿/.test(raw)) {
    guesses.color = 'green';
  } else if (/奶白|米白|白色|白卫衣|穿白|浅白|奶油白/.test(raw)) {
    guesses.color = 'white';
  } else if (/深蓝|藏蓝|蓝色|蓝外套|穿蓝|牛仔蓝|浅蓝/.test(raw)) {
    guesses.color = 'blue';
  }

  // Tan activity synonyms
  if (/红薯|地瓜|烤番薯|吃东西|啃/.test(raw)) {
    guesses.activity = 'sweet_potato';
  } else if (/转笔|签字笔|圆珠笔|玩笔|写字/.test(raw)) {
    guesses.activity = 'spin_pen';
  } else if (/奶茶|捧杯|暖手|喝茶|热饮/.test(raw)) {
    guesses.activity = 'milk_tea';
  } else if (/截图|截屏|黑图|偷拍|拍大仙|录屏/.test(raw)) {
    guesses.activity = 'screenshot';
  }

  // Skeptic hidden object synonyms
  if (/咖啡|美式|拿铁|红薯|地瓜|冰饮/.test(raw)) {
    guesses.item = 'coffee_potato';
  } else if (/热红酒|红酒|红葡萄酒|肉桂|热酒|果酒/.test(raw)) {
    guesses.item = 'mulled_wine';
  } else if (/螺蛳粉|酸笋|米粉|嗦粉|臭粉/.test(raw)) {
    guesses.item = 'luosifen';
  } else if (/猫|橘猫|手办|玩偶|公仔|摆件/.test(raw)) {
    guesses.item = 'cat_figure';
  } else if (/糖|糖果|巧克力|薄荷糖|铁盒|零食/.test(raw)) {
    guesses.item = 'candy_tin';
  } else if (/空的|空杯|空气|啥也没有|什么都没|没装|喝完了|白水都没/.test(raw)) {
    guesses.item = 'empty';
  }

  // Bicker roommate mystery culprit synonyms
  if (/室友|物理课代表|他偷|就是他|对方吃/.test(raw)) {
    guesses.culprit = 'roommate';
  } else if (/你自己|自己吃|梦游|忘了|迷糊|你吃/.test(raw)) {
    guesses.culprit = 'self';
  } else if (/猫|野猫|橘猫|流浪猫|小动物|窗外叼/.test(raw)) {
    guesses.culprit = 'cat';
  }

  // Travel destinations
  if (/瑞士|阿尔卑斯|雪山/.test(raw)) {
    guesses.destination = '瑞士 · 阿尔卑斯山';
    guesses.destinationScene = 'alps_finale';
  } else if (/洛杉矶|加州|la\b/.test(lower)) {
    guesses.destination = '洛杉矶 · 落日晚风';
    guesses.destinationScene = 'la_sunset';
  } else if (/伦敦|英国|大本钟|london/.test(lower)) {
    guesses.destination = '伦敦 · 星夜灯火';
    guesses.destinationScene = 'london_lights';
  } else if (/都去|全去|小孩子才做选择/.test(raw)) {
    guesses.destination = '洛杉矶→伦敦→阿尔卑斯环球线';
    guesses.destinationScene = 'alps_finale';
  }

  // --- Direct Free-Text Punishments & House Rules targeting Tan Daoyou ---
  let tanCommand: ParsedUtterance['tanCommand'];
  const ruleMatch = raw.match(/(?:新行规|立个行规|定个行规|宣布行规|以后规定)[：:：\s]*(.+)/);
  if (ruleMatch && ruleMatch[1]?.trim().length >= 2) {
    tanCommand = { action: 'new_rule', customRuleText: ruleMatch[1].trim().slice(0, 26) };
  } else if (/解禁|放出|解除禁言|放你出来/.test(raw)) {
    tanCommand = { action: 'unmute' };
  } else if (/禁言|闭嘴吧|捂嘴|关小黑屋|封嘴/.test(raw)) {
    tanCommand = { action: 'mute' };
  } else if (/恢复房管|还你房管|重新当房管/.test(raw)) {
    tanCommand = { action: 'restore_mod' };
  } else if (/撤.*房管|取消房管|剥夺房管|降为平民|撸了房管/.test(raw)) {
    tanCommand = { action: 'demote' };
  } else if (/踢下麦|踢出去|滚下麦|踹下麦/.test(raw)) {
    tanCommand = { action: 'kick_mic' };
  } else if (/没收俗钱|充公|把元宝交出来|没收元宝/.test(raw)) {
    tanCommand = { action: 'confiscate' };
  } else if (/罚.*奶茶|交奶茶|请喝奶茶/.test(raw)) {
    tanCommand = { action: 'fine_milktea' };
  } else if (/罚.*饺子|交饺子|请吃饺子/.test(raw)) {
    tanCommand = { action: 'fine_dumpling' };
  } else if (/罚.*火箭|刷火箭赎罪/.test(raw)) {
    tanCommand = { action: 'fine_rocket' };
  } else if (/罚.*蛋糕|交蛋糕/.test(raw)) {
    tanCommand = { action: 'fine_cake' };
  } else if (/检讨|写检讨|反省|道歉信/.test(raw)) {
    tanCommand = { action: 'apology' };
  } else if (/贴符|封印谭|镇住谭|糊你一脸符/.test(raw)) {
    tanCommand = { action: 'talisman_seal' };
  } else if (/原谅你|饶了你|赦免|算了不罚|放过你/.test(raw)) {
    tanCommand = { action: 'forgive' };
  }

  const globalIntents = {
    rainStop: /雨停|停雨|不下了|下雪|转雪|晴天|风水|感觉来/.test(raw),
    rainChaos: /越下越大|暴雨|打雷|下猪雨|冰雹/.test(raw),
    namingRule: /行规|只能我叫|不许叫我道友|谁定的/.test(raw),
    thankRocket: /谢谢火箭|感谢.*火箭|谢谢老铁|感谢老铁|感谢榜一/.test(raw),
    feeBanter: /俗钱|拿走|不要钱|吃饭|收费|打钱/.test(raw),
    piggyMention: /猪|小红猪|柠檬猪|猜猪/.test(raw),
    tanMention: /谭道友|道友|场控|榜一/.test(raw),
  };

  return {
    raw,
    isQuestion,
    isRevision,
    isRevealIntent,
    isRefusalOrHangup,
    isAbsurdJoke,
    isRematchRequest,
    probes,
    guesses,
    tanCommand,
    globalIntents,
  };
}
