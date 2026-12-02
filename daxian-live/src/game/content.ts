import {
  CallerRequest,
  FortuneStick,
  JourneyStopId,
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
  { name: '砂糖橘批发商' },
  { name: '凌晨两点的猫头鹰' },
];

export interface BanterChain {
  weather?: 'rain' | 'snow' | 'any';
  lines: Array<{ who: number; text: string }>;
}

// Weather-safe multi-line viewer-to-viewer organic banter chains
export const BANTER_CHAINS: BanterChain[] = [
  {
    weather: 'any',
    lines: [
      { who: 0, text: '刚刷进来，这兔子戴个棕色大眼镜怎么越看越精神😂' },
      { who: 4, text: '@爱吃香菜的雪人 别小看，这可是江湖传说笑死了大仙！' },
      { who: 14, text: '而且榜一谭道友最爱在直播间卡漏洞拆台，待会肯定有好戏看！' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 2, text: '桌子上那块木牌写着“不准不要钱”，我怎么隐约觉得背面有诈' },
      { who: 3, text: '让大仙多翻两下牌子看看，绝对能把谭道友钓出来杠！' },
      { who: 14, text: '坐等收费风波！前排瓜子小板凳已就位！' },
    ],
  },
  {
    weather: 'rain',
    lines: [
      { who: 7, text: '窗外雨下得好烦啊，圣诞夜想出门看灯来着🌧️' },
      { who: 10, text: '让大仙先预测一下，再揉揉水晶球看风水呗！' },
      { who: 1, text: '对对对，说不定大仙感觉一来，这雨真就停了转雪！' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 15, text: '我是学物理的，这直播间看着就很离谱，但我居然看了十分钟' },
      { who: 12, text: '@物理课代表路过 别走！待会大仙亲笔写符帅得你把牛顿都忘了' },
      { who: 6, text: '大仙快摇一下签筒！我今晚宵夜吃烤冷面还是睡觉全看这一签了！' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 8, text: '今年冬天好想直接飞去瑞士阿尔卑斯山看雪山极光啊' },
      { who: 11, text: '我去伦敦逛圣诞书店或者去洛杉矶吹晚风也行，只要别在工位就行' },
      { who: 5, text: '桌角那只墨镜小红猪抱元宝也太嚣张了，听说今晚有猜猪名场面！' },
    ],
  },
  {
    weather: 'snow',
    lines: [
      { who: 16, text: '窗外雪景配月亮也太浪漫了，刚才那一波喊停雨我起鸡皮疙瘩了❄️' },
      { who: 13, text: '我驯鹿刚擦完挡风玻璃，这雪下得刚刚好！' },
      { who: 18, text: '大仙今晚状态封神了，点赞手指都快按冒烟！' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 16, text: '大仙刚才是不是偷偷斜眼看公屏了！！眼神好有戏哈哈哈哈' },
      { who: 0, text: '点他耳朵试试！那两只长耳朵绝对是玄学信号接收器' },
      { who: 9, text: '别乱戳大仙眼镜，歪了待会又要推眼镜反光装高人了😂' },
    ],
  },
];

export const AMBIENT_LINES_RAIN = [
  '这圣诞夜怎么还下起雨了呀，大仙快看看风水！🌧️',
  '听着窗外雨声看疯狂兔子大仙吐舌头居然莫名解压',
  '大仙等感觉来了吗？这雨今晚到底停不停啊？',
  '打卡2026圣诞特别场！前排瓜子热红酒已备好',
  '听说点谭道友的名字就能随便治他？真的假的哈哈',
  '大仙摇个签筒呗！求一个明年不加班只发财签！',
  '刚进直播间，今天这风水看着是要出名场面的节奏',
  '窗外雨点啪啪响，大仙掐指一算看看会不会转雪呗',
];

export const AMBIENT_LINES_SNOW = [
  '哇！！窗外飘雪配弯月太美了！！大仙神了！！❄️🌙',
  '刚才真把圣诞夜雨喊停转雪了，我现在彻底信玄学了',
  '雪夜+灯笼+一只戴大眼镜的疯狂兔子，年度最绝直播间',
  '大仙名不虚传！！今晚的锦鲤好运我先吸一大口！',
  '雪花一飘氛围感直接拉满，舍不得退出直播间了',
  '坐等谭道友作死违规，大仙别手软直接禁言或贴符！',
  '有人截到大仙刚才推眼镜反光的帅图吗？求发群里！',
  '圣诞夜听大仙一本正经胡说八道，笑得我肚子痛😂',
];

export const AMBIENT_LINES_FINALE = [
  '卧槽！！窗外变成阿尔卑斯山极光雪夜了！！美哭了！！🌌',
  '2026圣诞快乐！！大仙永远平安发大财！！🎄✨',
  '88.8w人在线见证！从开播笑到极光下播，太值了！',
  '刚才洛杉矶→伦敦→阿尔卑斯那趟圣诞旅程我截了二十张图！',
  '看到桌上的圣诞蛋糕了🎂 祝大仙先吃第一口！',
  '愿2027年雪山明月、花开晚风、好运与大财全都在路上！',
  '年度最佳沉浸直播间没有之一，明年圣诞我还来蹲！',
];

export const AMBIENT_LINES_TAN_MUTED = [
  '哈哈哈哈谭道友还在小黑屋里干瞪眼呢，太解气了！',
  '榜一大哥被禁言后安静如鸡，公屏空气都清新了😂',
  '快看谭道友憋不住又要刷抗议元宝了哈哈哈哈',
];

export const AMBIENT_LINES_TAN_SEALED = [
  '哈哈哈哈大仙亲笔黄符糊榜一脸的画面我能笑到明年！',
  '灵符镇压真的管用，谭道友说话都自动带彩虹屁了😂',
  '求大仙给我也画一张同款镇压符，贴我闹钟上！',
];

export const AMBIENT_LINES_CALLER_REACTION = [
  '屏住呼吸！看大仙这波怎么套话推理！',
  '大仙眼神眯起来了，看来天机正在加载中👀',
  '前排瓜子嗑起来，坐等关磨砂揭晓真相！',
  '感觉这题有点难度啊，大仙千万稳住别翻车哈哈',
];

export const JOIN_NOTICES = [
  '骑着麋鹿滑进了直播间',
  '端着一杯热红酒进入直播间',
  '慕名而来围观大仙算命',
  '抱着小红猪冲进了直播间',
  '从工位偷偷摸鱼溜进直播间',
  '举着瓜子板凳来看谭道友挨罚',
  '裹着圣诞毛毯蹲进了直播间',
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

// Diverse callers with distinct personalities & mechanics
export const REGULAR_CALLERS: CallerRequest[] = [
  {
    id: 'fish',
    name: '小鱼干不加辣',
    tag: '隔屏多维盲猜',
    teaser: '开着磨砂防偷看！姿势、朝向、穿着全锁好了，随便套话猜！',
    priority: 1,
  },
  {
    id: 'skeptic',
    name: '量子算命学',
    tag: '限3问·暗盒踢馆',
    teaser: '不锈钢暗盒里藏了东西，严格只给 3 次追问机会，猜中刷火箭！',
    priority: 2,
  },
  {
    id: 'bicker',
    name: '熬夜冠军小王',
    tag: '公屏互掐·玄学断案',
    teaser: '最后一颗圣诞橘子神秘失踪！室友就在公屏狡辩，求大仙盘问断案！',
    priority: 3,
  },
  {
    id: 'worker',
    name: '钱包在哭',
    tag: '俗钱大考·延时开奖',
    teaser: '公司圣诞抽奖马上开奖！先奉上诚意俗钱，求大仙断吉凶！',
    priority: 4,
  },
  {
    id: 'traveler',
    name: '想逃去过冬',
    tag: '远行问卦·无标答',
    teaser: '年假纠结飞洛杉矶、伦敦还是瑞士雪山，求大仙凭直觉指路！',
    priority: 5,
  },
  {
    id: 'veteran',
    name: '锦鲤转发专业户',
    tag: '熟客返场·荒诞起名',
    teaser: '蹲完上半场笑晕了！求大仙给我明年要养的圆滚滚小猫赐霸气道号！',
    priority: 6,
  },
];

export const TAN_BLIND_REQUEST: CallerRequest = {
  id: 'tan_blind_test',
  name: '谭道友',
  tag: '法力摸底·盲猜考',
  teaser: '光猜路人不算本事！大仙敢不敢盲猜我啥姿势、朝哪、手里干嘛？',
  isVip: true,
  isTan: true,
  priority: 10,
};

export const TAN_PIGGY_REQUEST: CallerRequest = {
  id: 'tan_piggy_duel',
  name: '谭道友',
  tag: '坐庄·每日猜猪',
  teaser: '六个红金盲盒我亲手锁好了！来战【小红猪】和加赛【柠檬猪】！',
  isVip: true,
  isTan: true,
  priority: 11,
};

export const TAN_FINALE_REQUEST: CallerRequest = {
  id: 'tandaoyou',
  name: '谭道友',
  tag: '圣诞压轴·大仙自算',
  teaser: '今晚名场面全记小本本了——压轴一卦，大仙给自己算一趟圣诞远行？',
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

// --- Randomized Locked Secret Generators (strictly locked BEFORE player interacts!) ---

export function rollFishSecret(): LockedFishSecret {
  const postures: Array<Pick<LockedFishSecret, 'posture' | 'postureCanon'>> = [
    { posture: '盘腿窝在沙发里', postureCanon: 'crossleg' },
    { posture: '翘着二郎腿抖脚', postureCanon: 'crossed_knee' },
    { posture: '半窝在床上靠着抱枕躺着', postureCanon: 'lounging' },
    { posture: '趴在书桌上托腮', postureCanon: 'leaning' },
    { posture: '单手插兜站在窗边', postureCanon: 'standing' },
  ];
  const facings: Array<Pick<LockedFishSecret, 'facing' | 'facingCanon'>> = [
    { facing: '背对着窗户', facingCanon: 'window' },
    { facing: '正对着暖黄台灯', facingCanon: 'lamp' },
    { facing: '面朝正前方盯着屏幕', facingCanon: 'front' },
    { facing: '面朝正北迎风坐', facingCanon: 'north' },
    { facing: '面朝正南晒暖气', facingCanon: 'south' },
  ];
  const outfits: Array<Pick<LockedFishSecret, 'color' | 'colorCanon' | 'outfitCanon' | 'colorHex'>> = [
    { color: '大红色圣诞毛衣', colorCanon: 'red', outfitCanon: 'sweater', colorHex: '#c92a2a' },
    { color: '荧光绿居家睡衣', colorCanon: 'green', outfitCanon: 'pajamas', colorHex: '#2b9348' },
    { color: '奶白色软糯睡衣卫衣', colorCanon: 'white', outfitCanon: 'hoodie', colorHex: '#f1ece2' },
    { color: '深蓝色厚外套', colorCanon: 'blue', outfitCanon: 'coat', colorHex: '#275dad' },
  ];
  return {
    ...postures[Math.floor(Math.random() * postures.length)],
    ...facings[Math.floor(Math.random() * facings.length)],
    ...outfits[Math.floor(Math.random() * outfits.length)],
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
        sound: '晃一下能听到细碎冰块撞壁的咔哒声，旁边好像还闷着一小块软东西。',
        smell: '苦中带着一股让人突然饿了的焦甜烤香气。',
        temp: '下半截杯壁凉丝丝的，上面居然还混着一点热乎气。',
        weight: '拿在手里沉甸甸的，属于打工人双倍续命分量。',
        edible: '严格来说能吃也能喝，主打一个冰火两重天提神组合。',
        redHerring: '别往养生茶猜啊，里面绝对没有枸杞！',
      },
    },
    {
      item: '热红酒加肉桂棒',
      canon: 'mulled_wine',
      emoji: '🍷',
      clues: {
        sound: '摇起来是顺滑的液体晃荡声，偶尔有一根硬硬的小木条轻敲杯壁。',
        smell: '拧开一条缝就能闻到甜橙、香料和微醺的温暖果香。',
        temp: '摸着外壳暖烘烘的，特别应圣诞夜的景。',
        weight: '大半杯液体，不算太沉但很有垂坠感。',
        edible: '是圣诞夜大人专属热饮，喝完脸会红扑扑的。',
        redHerring: '颜色很深，但发誓绝对不是酱油或可乐！',
      },
    },
    {
      item: '昨晚剩的半碗螺蛳粉',
      canon: 'luosifen',
      emoji: '🍜',
      clues: {
        sound: '晃起来沉闷闷的，听着既有浓汤又有缠在一起的条状物。',
        smell: '我真不敢拧开盖子，怕把隔壁屋的猫当场熏晕过去……',
        temp: '刚微波炉热完塞进去的，烫得相当危险。',
        weight: '特别沉，堪比小型宿舍生化武器。',
        edible: '能吃，而且有人爱得要死、有人闻一眼就想报警。',
        redHerring: '发誓不是榴莲，比榴莲更有穿透力！',
      },
    },
    {
      item: '一只蜷着睡觉的橘猫手办',
      canon: 'cat_figure',
      emoji: '🐱',
      clues: {
        sound: '轻轻摇一下发出“咚咚”的实心塑料轻撞声，一滴水都没有！',
        smell: '完全没食物味，顶多有一点刚拆盲盒的新塑料味。',
        temp: '完全常温，摸着杯身跟室温一模一样。',
        weight: '偏轻，晃动时重心全集中在杯底那一小坨实心物上。',
        edible: '不能吃！谁规定保温暗盒里一定装吃的喝的😏',
        redHerring: '圆滚滚的但可不是鸡蛋，毛茸茸的气质全靠涂装！',
      },
    },
    {
      item: '塞满圣诞薄荷糖的铁盒',
      canon: 'candy_tin',
      emoji: '🍬',
      clues: {
        sound: '一晃哗啦啦响成一片，像无数小豆子撞击金属一样清脆！',
        smell: '凑近闻有一丝清清凉凉的甜香，直冲天灵盖。',
        temp: '摸着偏凉，金属碰撞感十足，绝不是热饮。',
        weight: '中等偏轻，里面碎碎的小颗粒特别多。',
        edible: '能吃，一颗提神醒脑，圣诞聚会必备小零嘴。',
        redHerring: '听着像零钱罐？哈哈我可没那么俗！',
      },
    },
    {
      item: '彻底空的，只装了空气',
      canon: 'empty',
      emoji: '💨',
      clues: {
        sound: '听，我敲一下杯身，回音空旷又清亮，里面啥也没撞响！',
        smell: '啥味儿没有，纯粹的 2026 圣诞夜新鲜空气。',
        temp: '就是普通室温，不冷不热。',
        weight: '轻得离谱，像拿了个寂寞！',
        edible: '你要是非说喝西北风算吃的话……那倒也能勉强算😂',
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
      truthLine: '物理课代表刚才嘴滑说漏了“那橘子本来就酸”，书桌抽屉角落还压着两片刚剥的橘子皮！',
      roommateDefense: '@熬夜冠军小王 别乱甩锅啊！昨晚十一点我才从实验室回来，再说你昨晚通风窗户也没扣紧吧？',
      clues: {
        location: '昨晚十点我把橘子放在靠窗书桌的白盘子里，今早只剩空盘子，旁边倒多了一张室友常用的草稿纸。',
        timeline: '室友说十一点才回，可十点半门口好像响过钥匙声；我也确实中途戴耳机刷了半小时手机没留意。',
        window: '窗户虚掩着留了一指宽的透气缝（室友说他怕闷），但纱窗看着还算完整，没发现明显动物抓痕。',
        trash: '我翻了我床边垃圾桶，里面全是擦眼镜纸没见果皮；室友那个带盖小垃圾桶刚被他顺手套了新袋子。',
        smell: '屋里淡淡飘着一点柑橘香——室友硬说那是他新买的橙花护手霜，可味道偏偏从他书桌抽屉缝飘出来！',
        roommateSlip: '@熬夜冠军小王 谁稀罕你那颗又皱又酸的小橘子啊……诶不对，我是看它外表皱猜它酸的！',
      },
    },
    {
      culprit: 'self',
      culpritLabel: '其实是你自己半夜迷糊吃掉的',
      truthLine: '你自己床边垃圾桶最底层纸巾下面藏着一整圈新鲜橘子皮，大拇指缝还留着一点浅黄汁印！',
      roommateDefense: '@熬夜冠军小王 笑死，昨晚十点我确实看到阳台闪过一只猫影，但凌晨两点是谁在被窝里嘎吱剥东西的？',
      clues: {
        location: '昨晚十点我把橘子放在离我床头伸手两步远的书桌盘子里，今早盘子好端端摆在原位，一点没歪。',
        timeline: '室友十点半就戴降噪耳塞打呼了；我倒是半夜两点迷迷糊糊醒来刷了会儿大仙切片，后来断片睡着了。',
        window: '刚才室友说十点在阳台见过野猫晃过去，不过我刚一拉插销——窗户和纱窗都扣得严严实实的。',
        trash: '表面看俩垃圾桶都挺干净……等等，我扒开自己床边废纸团最底层，好像压着一小块湿润的橙色果皮？！',
        smell: '室友手上只有肥皂味；我凑近闻了下自己右手大拇指，嘶……怎么真有一丝淡淡的橘子甜香？',
        roommateSlip: '@熬夜冠军小王 我真戴耳塞睡死了！你别冤枉阳台那只猫，先翻翻你自己床底和垃圾桶底层吧！',
      },
    },
    {
      culprit: 'cat',
      culpritLabel: '是被窗台路过的胖橘猫顺走的',
      truthLine: '纱窗下角被从外面顶开了一掌宽的暗缝，阳台栏杆还留着湿泥印与一撮橘白软毛——楼下胖橘干的好事！',
      roommateDefense: '@熬夜冠军小王 冤枉！我刚涂的是柑橘味护手霜！而且昨晚我俩不都听见窗台“啪嗒”响了一声吗？',
      clues: {
        location: '昨晚橘子放在紧贴阳台的书桌白盘子里，今早盘子被拱偏了半截，桌沿居然还沾了一星半点灰土。',
        timeline: '室友昨晚确实十一点才回来还喊口渴，不过零点左右我俩各自戴着耳机时，阳台外隐约响过一声轻跳。',
        window: '猛一看窗户是关着的，可凑近检查纱窗底边——居然被从外往里顶开了一巴掌宽的缝，窗台有点泥印子！',
        trash: '我把宿舍里里外外两个垃圾桶全翻了个底朝天，连半片橘子皮、甚至一颗橘子籽都没找着！',
        smell: '室友手上确实带点柑橘味（他亮出了橙花护手霜瓶子），屋里却没剥过橘子的酸甜汁水味，反倒阳台栏杆挂了撮毛。',
        roommateSlip: '@熬夜冠军小王 真不是我！护手霜瓶子我都举镜头前了，你快去摸摸纱窗最底下那个角是不是松了！',
      },
    },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

export const PIGGY_DECOYS = [
  { name: '摸鱼猪', line: '这只正戴着耳机在工位摸鱼，不是目标猪！', icon: '🎧🐷' },
  { name: '干饭猪', line: '满嘴油光刚炫完烤红薯，不是目标猪！', icon: '🍠🐷' },
  { name: '熬夜猪', line: '顶着俩黑眼圈喊你早睡，不是目标猪！', icon: '🌙🐷' },
  { name: '自拍猪', line: '举着自拍杆抢镜呢，不是目标猪！', icon: '📸🐷' },
  { name: '发财梦猪', line: '手里举着一块“老板画的饼”，不是目标猪！', icon: '🫓🐷' },
];

export const WISH_DESTINATIONS = [
  {
    id: 'swiss_town' as JourneyStopId,
    name: '瑞士 · 阿尔卑斯雪夜',
    scene: 'alps_finale' as const,
    blessing: '愿2027有雪山、有明月、有清冽自由的风，抬头就能看见一整片星空！',
  },
  {
    id: 'la' as JourneyStopId,
    name: '洛杉矶 · 落日晚风',
    scene: 'la_sunset' as const,
    blessing: '愿2027有永远灿烂的加州日落、海风与花开时节，天天开心发大财！',
  },
  {
    id: 'london' as JourneyStopId,
    name: '伦敦 · 星夜灯火',
    scene: 'london_lights' as const,
    blessing: '愿2027漫步在温柔的伦敦街灯下，淋不到烦心雨，转角都是好运气！',
  },
];

export interface JourneyStopConfig {
  id: JourneyStopId;
  city: string;
  subtitle: string;
  image: string;
  windowScene: 'la_sunset' | 'london_lights' | 'alps_finale';
  actionLabel: string;
  actionHint: string;
  daxianIntro: string;
  tanIntro: string;
  interactDaxianLine: string;
  interactTanLine: string;
  postcardCaption: string;
  blessing: string;
  chatBurst: string[];
}

export const JOURNEY_STOPS: Record<JourneyStopId, JourneyStopConfig> = {
  la: {
    id: 'la',
    city: '洛杉矶 · 落日晚风',
    subtitle: '圣莫尼卡海滨栈道 · 晚风外景直播',
    image: './assets/journey_la.jpg',
    windowScene: 'la_sunset',
    actionLabel: '🎡 预测日落 & 点亮摩天轮',
    actionHint: '轻点落日摩天轮或海面，吹散一整年的烦恼！',
    daxianIntro: '哇塞！移动玄学外景车落地洛杉矶！这粉色落日配加州晚风，连本大仙的兔耳朵都吹飘逸了！',
    tanIntro: '信号满格！老铁们跟着咱们隔空吹落日晚风——大仙快算一算这片晚霞，顺手把摩天轮点亮！',
    interactDaxianLine: '摩天轮点亮！！本大仙宣布：所有疲惫随太平洋晚风散去，只留日落、花开和发大财！',
    interactTanLine: '漂亮！圣莫尼卡落日邮戳已存进小本本，咱们这就动身飞往下一站！',
    postcardCaption: '在加州落日晚风里把烦恼吹进太平洋',
    blessing: '愿你的每一阵晚风都温柔，每一次出发都自在明亮。',
    chatBurst: [
      '卧槽！！居然真的带咱们外景直播飞来洛杉矶了！！🌴✨',
      '这落日粉橙色好治愈啊！！截屏当壁纸！！',
      '大仙兔耳朵被海风吹成飞机耳了哈哈哈哈！',
    ],
  },
  london: {
    id: 'london',
    city: '伦敦 · 星夜灯火',
    subtitle: '雪夜古董书店与大本钟 · 街头奇遇',
    image: './assets/journey_london.jpg',
    windowScene: 'london_lights',
    actionLabel: '🔔 推开圣诞书店 & 寻奇遇签文',
    actionHint: '轻点雪夜书店橱窗或红电话亭，触发伦敦圣诞奇遇！',
    daxianIntro: '叮咚！落地圣诞夜的伦敦街头！大本钟亮着暖光，居然没下烦心雨，下的是软绵绵的细雪！',
    tanIntro: '大仙你看路边那间亮灯书店和红电话亭，快推门看看里面藏了什么奇遇签文！',
    interactDaxianLine: '铛——大本钟整点报时！书店签文亮出来了：“转角遇到好天气，抬头总有暖灯留着给你！”',
    interactTanLine: '哈哈连公屏的理科生都在刷“牛顿在伦敦也服大仙”了！继续下一站！',
    postcardCaption: '在伦敦雪夜书店与大本钟下抽中奇遇签文',
    blessing: '愿你在每一个微凉的夜晚，都能撞见亮着暖灯的街角与惊喜。',
    chatBurst: [
      '哇这伦敦雪夜书店也太有圣诞电影感了吧！！❄️📚',
      '大本钟响起来那一刻鸡皮疙瘩起来了！！',
      '物理课代表：我在伦敦宣布，今晚听大仙的！',
    ],
  },
  swiss_town: {
    id: 'swiss_town',
    city: '瑞士 · 雪夜童话小镇',
    subtitle: '传送偏差落脚点 · 圣诞市集与雪夜校准',
    image: './assets/journey_swiss_town.jpg',
    windowScene: 'alps_finale',
    actionLabel: '🛷 挑件圣诞纪念品 & 校准传送坐标',
    actionHint: '先在雪夜小镇挑一份暖心纪念品，再校准法力坐标！',
    daxianIntro: '诶？传送法力稍微偏了五公里，直接落进了雪山脚下的圣诞童话小镇！这热红酒香气绝了！',
    tanIntro: '哈哈大仙这叫“精准偏离的艺术”！顺便在雪夜木屋摊挑件纪念品带在身上，再校准坐标继续飞！',
    interactDaxianLine: '纪念品收好，坐标校准完毕！！本大仙的传送术稳得离谱！',
    interactTanLine: '小镇圣诞邮戳已盖章！这件纪念品我帮您好好收着，后面还有大用处！',
    postcardCaption: '传送偏差意外落脚雪夜童话小镇，收获暖心纪念品',
    blessing: '愿旅途里每一次意外绕路，都撞见意料之外的小惊喜。',
    chatBurst: [
      '哈哈哈哈传送偏五公里落进圣诞市集，大仙法力真懂享受！🎄',
      '木屋暖灯配厚雪也太童话了吧！！',
      '大仙顺手给我带杯热可可回来呀！',
    ],
  },
  alps: {
    id: 'alps',
    city: '瑞士 · 阿尔卑斯山巅',
    subtitle: '终站 · 雪山明月与圣诞极光露台',
    image: './assets/journey_alps.jpg',
    windowScene: 'alps_finale',
    actionLabel: '✨ 点亮极光 & 放飞圣诞许愿灯',
    actionHint: '轻点雪山极光夜空，见证圣诞夜最终高潮！',
    daxianIntro: '到了！！阿尔卑斯雪山露台！！好圆好亮的弯月，还有一整片翡翠金极光在头顶跳舞！',
    tanIntro: '全网一起在雪山极光下过 2026 圣诞夜！大仙，最后一下交给你——点亮整片极光吧！',
    interactDaxianLine: '极光满格！！愿2027有雪山明月、花开晚风，平安开心发大财！🎄🌌',
    interactTanLine: '热腾腾的圣诞蛋糕已经在直播间供桌上等着了，咱们回棚切蛋糕正式下播！',
    postcardCaption: '在雪山明月下点亮阿尔卑斯圣诞极光',
    blessing: '愿雪山明月与星辰皆如愿，新的一年永远轻盈、热烈、尽兴！',
    chatBurst: [
      '天呐！！阿尔卑斯山极光！！泪目又想笑！！🌌🎄',
      '2026 圣诞快乐笑死了大仙！！永远发大财！！',
      '这一趟旅程太值了，舍不得下播！！❤️',
    ],
  },
};
