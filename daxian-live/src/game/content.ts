import {
  CallerRequest,
  FortuneStick,
  LockedBickerSecret,
  LockedFishSecret,
  LockedSkepticSecret,
  LockedTanBlindSecret,
  LockedWorkerSecret,
} from '../types';

export interface ViewerPersona {
  name: string;
  badge?: string;
  badgeType?: 'vip' | 'mod' | 'caller';
}

export const VIEWERS: ViewerPersona[] = [
  { name: '爱吃香菜的雪人' },
  { name: '熬夜冠军小王' },
  { name: '奶茶三分糖去冰' },
  { name: '工位风水研究员', badge: '玄学铁粉', badgeType: 'vip' },
  { name: '路过看热闹的猫' },
  { name: '被窝封印解除失败' },
  { name: '半夜想吃烤冷面' },
  { name: '周一过敏体质' },
  { name: '阿尔卑斯在逃土拨鼠' },
  { name: '发财树又黄叶了' },
  { name: '今天也不想加班' },
  { name: '热红酒续杯选手' },
  { name: '锦鲤转发专业户', badge: '锦鲤', badgeType: 'vip' },
  { name: '圣诞老人代驾' },
  { name: '专业起哄第一名' },
  { name: '物理课代表路过' },
  { name: '大仙眼镜代言人' },
];

// Multi-line viewer-to-viewer organic banter chains (keeps chat vividly alive!)
export const BANTER_CHAINS: Array<Array<{ who: number; text: string }>> = [
  [
    { who: 0, text: '刚刷进来，这兔子戴个棕色大眼镜怎么越看越精神😂' },
    { who: 4, text: '@爱吃香菜的雪人 别小看，这可是江湖传说笑死了大仙！' },
    { who: 14, text: '而且听说榜一谭道友最爱在直播间故意拆台，待会肯定有好戏看！' },
  ],
  [
    { who: 2, text: '桌子上那块牌子写着“不准不要钱”，我怎么隐约觉得有诈' },
    { who: 3, text: '你让大仙翻一下牌子看看背面，绝对能把谭道友钓出来杠！' },
    { who: 14, text: '坐等收费风波！前排瓜子已就位！' },
  ],
  [
    { who: 7, text: '窗外雨下得好烦啊，圣诞夜想出门看灯来着' },
    { who: 10, text: '让大仙摸摸水晶球算一下雨啥时候停呗，算卦讲究风水！' },
    { who: 1, text: '对对对，等大仙感觉来了没准一发功就转雪了' },
  ],
  [
    { who: 15, text: '我是学物理的，这直播间看着就很离谱，但我居然看了十分钟' },
    { who: 12, text: '@物理课代表路过 别走！待会大仙画符字体帅得你把牛顿都忘了' },
    { who: 6, text: '大仙快摇一下签筒！我今晚宵夜吃烤冷面还是睡觉全看这一签了！' },
  ],
  [
    { who: 8, text: '好想今年冬天直接飞去瑞士阿尔卑斯山看雪山月亮啊' },
    { who: 11, text: '我去伦敦淋雨或者去洛杉矶吹晚风也行，只要别在工位就行' },
    { who: 5, text: '桌角那个墨镜小猪抱元宝也太嚣张了，听说今晚谭道友要拉大仙猜猪猪！' },
  ],
  [
    { who: 16, text: '大仙刚才是不是偷偷斜眼看公屏了！！眼神好有戏哈哈哈哈' },
    { who: 0, text: '点他耳朵试试！我感觉大仙那两只长耳朵手感一定很好' },
    { who: 9, text: '别乱戳大仙眼镜，歪了待会又要推眼镜装高人了😂' },
  ],
];

export const AMBIENT_LINES_RAIN = [
  '这圣诞夜怎么还下起雨了呀，大仙快看看风水！',
  '听着雨声看大仙吐舌头居然莫名解压',
  '大仙等感觉来了吗？这雨到底停不停啊🌧️',
  '打卡2026圣诞特别场！前排瓜子已备好',
  '听说大仙可以随便处罚榜一谭道友？点他名字就能整他吗哈哈',
  '大仙摇个签筒呗！求一个明年不加班签！',
];

export const AMBIENT_LINES_SNOW = [
  '哇！！窗外下雪了！！大仙神了！！❄️',
  '刚才是真的把雨喊停转雪了吗，鸡皮疙瘩起来了',
  '圣诞夜配雪景还有一只疯狂兔子在算命，这画面太绝了',
  '大仙名不虚传！！今晚的锦鲤我先吸一口！',
  '月亮出来啦🌙 氛围感直接拉满！',
  '坐等谭道友作死违规，大仙别手软直接禁言！',
];

export const AMBIENT_LINES_FINALE = [
  '卧槽！！窗外变成阿尔卑斯山极光雪夜了！！太美了吧！！',
  '2026圣诞快乐！！大仙永远发大财！！🎄✨',
  '88.8w人在线见证！今晚真是封神直播！',
  '大仙给自己算的那一卦肯定是最灵的！',
  '看到圣诞蛋糕了🎂 一对一吃蛋糕必须安排上！',
  '祝大仙明年想去哪就飞去哪，花开、晚风、月亮和星星全都有！',
];

export const JOIN_NOTICES = [
  '骑着麋鹿滑进了直播间',
  '带着一杯热红酒进入直播间',
  '慕名而来围观大仙算命',
  '抱着小红猪冲进了直播间',
  '从工位偷偷摸鱼溜进直播间',
  '举着瓜子板凳来看谭道友挨罚',
];

export const FORTUNE_STICKS: FortuneStick[] = [
  {
    rank: '上上签',
    title: '立刻吃顿好的',
    verse: '卦象显示你此刻缺的不是缘分，是一顿热腾腾的好吃的。',
    vibe: 'lucky',
  },
  {
    rank: '猪神签',
    title: '小红猪护体',
    verse: '今日忌盲目自信，宜顺着直觉反向操作，必避雷区。',
    vibe: 'piggy',
  },
  {
    rank: '发财签',
    title: '俗钱滚滚来',
    verse: '嘴上说着拿走拿走，钱包已经诚实地自动张开。',
    vibe: 'money',
  },
  {
    rank: '远行签',
    title: '雪山与晚风',
    verse: '等花开或下雪时节，有一张通往远方的机票正在朝你招手。',
    vibe: 'travel',
  },
  {
    rank: '离谱签',
    title: '大仙说准就准',
    verse: '天机不可泄露，但大仙推了一下眼镜，说明事情已经稳了一半。',
    vibe: 'chaos',
  },
  {
    rank: '治杠签',
    title: '专治榜一嘴硬',
    verse: '今日宜立新行规，凡故意拆台者皆须上交热奶茶一杯。',
    vibe: 'chaos',
  },
  {
    rank: '玄学签',
    title: '柠檬猪降临',
    verse: '哪怕前面连错五次，下一把照样能一发入魂翻盘！',
    vibe: 'piggy',
  },
];

// Regular callers (diverse mechanics, zero math quizzes!)
export const REGULAR_CALLERS: CallerRequest[] = [
  {
    id: 'fish',
    name: '小鱼干不加辣',
    tag: '隔屏多维盲猜',
    teaser: '开着磨砂防偷看，支持追问套话，求大仙盲猜我的状态！',
    priority: 1,
  },
  {
    id: 'skeptic',
    name: '量子算命学',
    tag: '三轮追问·暗盒踢馆',
    teaser: '保温杯/暗盒里藏了东西，给您三次套话机会，猜中刷火箭！',
    priority: 2,
  },
  {
    id: 'bicker',
    name: '熬夜冠军小王',
    tag: '公屏互掐·玄学断案',
    teaser: '我最后一只圣诞橘子没了！室友就在公屏狡辩，求大仙断案！',
    priority: 3,
  },
  {
    id: 'worker',
    name: '钱包在哭',
    tag: '俗钱大考·延时开奖',
    teaser: '公司圣诞抽奖马上开奖！先奉上俗钱求大仙算一把！',
    priority: 4,
  },
  {
    id: 'traveler',
    name: '想逃去过冬',
    tag: '远行问卦·无标答',
    teaser: '拿了年假纠结飞洛杉矶、伦敦还是瑞士雪山，求大仙指路！',
    priority: 5,
  },
  {
    id: 'veteran',
    name: '锦鲤转发专业户',
    tag: '熟客返场·荒诞起名',
    teaser: '蹲完上半场太上头了！求大仙给我明年要养的猫起个霸气道号！',
    priority: 6,
  },
];

// Tan Daoyou's 3 signature on-mic challenges (true lore centerpiece!)
export const TAN_BLIND_REQUEST: CallerRequest = {
  id: 'tan_blind_test',
  name: '谭道友',
  tag: '首席法力测试员 · 盲猜挑战',
  teaser: '光猜观众不算本事！大仙敢不敢盲猜我现在啥姿势、朝哪、在干嘛？',
  isVip: true,
  isTan: true,
  priority: 10,
};

export const TAN_PIGGY_REQUEST: CallerRequest = {
  id: 'tan_piggy_duel',
  name: '谭道友',
  tag: '亲自坐庄 · 每日猜猪',
  teaser: '六个红金礼盒我亲手摆好了！大仙来战【小红猪】与【柠檬猪】！',
  isVip: true,
  isTan: true,
  priority: 11,
};

export const TAN_FINALE_REQUEST: CallerRequest = {
  id: 'tandaoyou',
  name: '谭道友',
  tag: '圣诞压轴 · 复盘与大仙自算',
  teaser: '今晚名场面我都记小本本上了——压轴这卦，大仙给自己算一下？',
  isVip: true,
  isTan: true,
  priority: 99,
};

export const PRESET_CUSTOM_RULES = [
  '不许再提小红猪黑历史',
  '发言必须先夸大仙英明',
  '谁拆台罚送两杯热奶茶',
  '不许质疑大仙字迹像密码',
];

// --- Randomized Locked Secret Generators (strictly locked BEFORE player speaks!) ---

export function rollFishSecret(): LockedFishSecret {
  const postures: Array<Pick<LockedFishSecret, 'posture' | 'postureCanon'>> = [
    { posture: '盘腿窝在沙发里', postureCanon: 'crossleg' },
    { posture: '翘着二郎腿抖脚', postureCanon: 'crossed_knee' },
    { posture: '趴在书桌上托腮', postureCanon: 'leaning' },
    { posture: '单手插兜站在窗边', postureCanon: 'standing' },
  ];
  const facings: Array<Pick<LockedFishSecret, 'facing' | 'facingCanon'>> = [
    { facing: '背对着窗户', facingCanon: 'window' },
    { facing: '正对着暖黄台灯', facingCanon: 'lamp' },
    { facing: '面朝正北迎风坐', facingCanon: 'north' },
    { facing: '面朝正南晒暖气', facingCanon: 'south' },
  ];
  const colors: Array<Pick<LockedFishSecret, 'color' | 'colorCanon' | 'colorHex'>> = [
    { color: '大红色圣诞毛衣', colorCanon: 'red', colorHex: '#c92a2a' },
    { color: '荧光绿睡衣', colorCanon: 'green', colorHex: '#2b9348' },
    { color: '奶白色卫衣', colorCanon: 'white', colorHex: '#e9e4db' },
    { color: '深蓝色厚外套', colorCanon: 'blue', colorHex: '#275dad' },
  ];
  return {
    ...postures[Math.floor(Math.random() * postures.length)],
    ...facings[Math.floor(Math.random() * facings.length)],
    ...colors[Math.floor(Math.random() * colors.length)],
  };
}

export function rollTanBlindSecret(): LockedTanBlindSecret {
  const postures: Array<Pick<LockedTanBlindSecret, 'posture' | 'postureCanon'>> = [
    { posture: '盘腿瘫在电竞椅上', postureCanon: 'crossleg' },
    { posture: '跷着二郎腿狂抖脚', postureCanon: 'crossed_knee' },
    { posture: '趴在桌上托腮盯屏幕', postureCanon: 'leaning' },
    { posture: '背着手站在窗边装深沉', postureCanon: 'standing' },
  ];
  const facings: Array<Pick<LockedTanBlindSecret, 'facing' | 'facingCanon'>> = [
    { facing: '面朝正北对着窗', facingCanon: 'north' },
    { facing: '面朝正南对着台灯', facingCanon: 'south' },
    { facing: '面朝正东对着书架', facingCanon: 'east' },
    { facing: '面朝正西对着房门', facingCanon: 'west' },
  ];
  const activities: Array<Pick<LockedTanBlindSecret, 'activity' | 'activityCanon' | 'activityEmoji'>> = [
    { activity: '偷偷啃烫手烤红薯', activityCanon: 'sweet_potato', activityEmoji: '🍠' },
    { activity: '手里疯狂转签字笔', activityCanon: 'spin_pen', activityEmoji: '🖊️' },
    { activity: '抱着热奶茶暖手', activityCanon: 'milk_tea', activityEmoji: '🧋' },
    { activity: '正偷偷截大仙翻白眼黑图', activityCanon: 'screenshot', activityEmoji: '📸' },
  ];
  return {
    ...postures[Math.floor(Math.random() * postures.length)],
    ...facings[Math.floor(Math.random() * facings.length)],
    ...activities[Math.floor(Math.random() * activities.length)],
  };
}

export function rollWorkerSecret(): LockedWorkerSecret {
  const pool: LockedWorkerSecret[] = [
    { prize: '特等奖：带薪休假一整周', tier: 'jackpot' },
    { prize: '二等奖：豪华火锅双人券', tier: 'mid' },
    { prize: '三等奖：圣诞限定暖手宝一只', tier: 'mid' },
    { prize: '安慰奖：大蒜味护手霜一管', tier: 'gag' },
    { prize: '老板现场画的超级大饼一张', tier: 'gag' },
  ];
  return { ...pool[Math.floor(Math.random() * pool.length)] };
}

export function rollSkepticSecret(): LockedSkepticSecret {
  const pool: LockedSkepticSecret[] = [
    {
      item: '冰美式配半块烤红薯',
      canon: 'coffee_potato',
      emoji: '🧋',
      clues: {
        sound: '晃一下能听到细碎的咔哒撞壁声，像硬块碰着液体。',
        smell: '苦中带着一股让人突然饿了的焦甜香气。',
        temp: '杯壁凉丝丝的，但旁边还沾着点热乎气。',
        weight: '拿在手里沉甸甸的，属于打工人续命分量。',
        redHerring: '别瞎猜，绝对不是什么养生枸杞茶！',
      },
    },
    {
      item: '热红酒加肉桂棒',
      canon: 'mulled_wine',
      emoji: '🍷',
      clues: {
        sound: '摇起来就是很顺滑的液体晃荡声，偶尔有一根小木条轻敲杯壁。',
        smell: '拧开一条缝就能闻到甜橙、香料和一点点微醺果香。',
        temp: '摸着外壳暖烘烘的，很应圣诞夜的景。',
        weight: '大半杯液体，不算太沉但很稳。',
        redHerring: '提示一下，颜色很深，但肯定不是酱油！',
      },
    },
    {
      item: '昨晚剩的半碗螺蛳粉',
      canon: 'luosifen',
      emoji: '🍜',
      clues: {
        sound: '晃起来沉闷闷的，感觉里面既有汤又有缠在一起的东西。',
        smell: '我真不敢拧开盖子，怕把隔壁屋的猫当场熏晕过去……',
        temp: '刚微波炉热完塞进去的，烫得很危险。',
        weight: '特别沉，堪比小型生化武器。',
        redHerring: '咳，我可以发誓不是榴莲，比榴莲更有穿透力！',
      },
    },
    {
      item: '一只蜷着睡觉的橘猫手办',
      canon: 'cat_figure',
      emoji: '🐱',
      clues: {
        sound: '轻轻摇一下会发出“咚咚”的实心塑料碰撞声，一滴水都没有！',
        smell: '完全没味道，顶多有一点刚拆盲盒的新塑料味。',
        temp: '常温，摸着杯身跟室温一模一样。',
        weight: '偏轻，晃动时重心全集中在杯底那一小坨。',
        redHerring: '别光盯着吃的喝的猜呀，谁规定保温杯里一定装液体的😏',
      },
    },
    {
      item: '塞满圣诞薄荷糖的铁盒',
      canon: 'candy_tin',
      emoji: '🍬',
      clues: {
        sound: '一晃哗啦啦响成一片，像下冰雹一样清脆！',
        smell: '凑近闻有一丝清清凉凉的甜味。',
        temp: '冰凉凉的金属触感，绝对不是热饮。',
        weight: '中等偏轻，里面碎碎的小颗粒特别多。',
        redHerring: '听着像零钱罐？哈哈我可没那么俗！',
      },
    },
    {
      item: '彻底空的，只装了空气',
      canon: 'empty',
      emoji: '💨',
      clues: {
        sound: '听，我敲一下杯身，回音空旷又清亮！',
        smell: '啥味儿没有，纯粹的2026圣诞夜新鲜空气。',
        temp: '就是普通室温，不冷不热。',
        weight: '轻得像拿了个寂寞！',
        redHerring: '我刚才故意装得很用力捧着，其实是演给大仙看的哈哈！',
      },
    },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function rollBickerSecret(): LockedBickerSecret {
  const pool: LockedBickerSecret[] = [
    {
      culprit: 'roommate',
      culpritLabel: '真是室友物理课代表偷吃的',
      truthLine: '物理课代表刚才在公屏急了，顺嘴说漏“那橘子本来就有点酸”——人赃并获！',
      roommateDefense: '@熬夜冠军小王 血口喷人！我刚一直写实验报告呢，怎么可能碰你那颗皱巴巴的橘子！',
    },
    {
      culprit: 'self',
      culpritLabel: '其实是你自己半夜迷糊吃掉的',
      truthLine: '你低头看看垃圾桶——里面躺着一瓣新鲜橘子皮，旁边还有你昨晚刷手机掉的纸巾！',
      roommateDefense: '@熬夜冠军小王 笑死，昨晚两点是谁一边看大仙海报一边嘎吱剥橘子的？自己查垃圾桶去！',
    },
    {
      culprit: 'cat',
      culpritLabel: '是被窗台路过的胖橘猫顺走的',
      truthLine: '阳台上多了一串梅花小脚印，连桌布角都被扯歪了——楼下那只三花胖橘干的好事！',
      roommateDefense: '@熬夜冠军小王 别冤枉我啊！刚才我明明看见阳台窗纱晃了一下，有毛茸茸的东西蹿过去了！',
    },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

export const PIGGY_DECOYS = [
  { name: '摸鱼猪', line: '这只正戴着耳机在工位摸鱼，不是小红猪！', icon: '🎧🐷' },
  { name: '干饭猪', line: '满嘴油光刚炫完烤红薯，不是小红猪！', icon: '🍠🐷' },
  { name: '熬夜猪', line: '顶着俩黑眼圈喊你早睡，不是小红猪！', icon: '🌙🐷' },
  { name: '自拍猪', line: '举着自拍杆抢镜呢，不是小红猪！', icon: '📸🐷' },
  { name: '发财梦猪', line: '手里举着一块“老板画的饼”，不是小红猪！', icon: '🫓🐷' },
];

export const WISH_DESTINATIONS = [
  {
    id: 'alps',
    name: '瑞士 · 阿尔卑斯山',
    scene: 'alps_finale' as const,
    blessing: '愿2027有雪山、有明月、有清冽自由的风，抬头就能看见一整片星空！',
  },
  {
    id: 'la',
    name: '洛杉矶 · 落日晚风',
    scene: 'la_sunset' as const,
    blessing: '愿2027有永远灿烂的加州日落、海风与花开时节，天天开心发大财！',
  },
  {
    id: 'london',
    name: '伦敦 · 星夜灯火',
    scene: 'london_lights' as const,
    blessing: '愿2027漫步在温柔的伦敦街灯下，淋不到烦心雨，转角都是好运气！',
  },
];
