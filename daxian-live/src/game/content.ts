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
  { name: '工位摸鱼中', badge: '铁粉', badgeType: 'vip' },
  { name: '路过看热闹的猫' },
  { name: '被窝封印中' },
  { name: '半夜想吃烤冷面' },
  { name: '周一不想上班' },
  { name: '山里看雪去' },
  { name: '发财树又黄叶了' },
  { name: '今天准点下班' },
  { name: '热红酒续杯' },
  { name: '锦鲤转发专业户', badge: '老粉', badgeType: 'vip' },
  { name: '雪夜散步中' },
  { name: '前排吃瓜' },
  { name: '物理课代表路过' },
  { name: '大仙眼镜粉' },
  { name: '砂糖橘管够' },
  { name: '两点还不睡' },
];

export interface BanterChain {
  weather?: 'rain' | 'snow' | 'any';
  lines: Array<{ who: number; text: string }>;
}

export const BANTER_CHAINS: BanterChain[] = [
  {
    weather: 'any',
    lines: [
      { who: 0, text: '刚刷进来，这兔子戴大眼镜怎么越看越精神' },
      { who: 4, text: '这可是笑死了大仙，晚上挺热闹的' },
      { who: 14, text: '蹲一会儿，谭道友估计很快就要开始挑事了' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 2, text: '桌上那块木牌写着不准不要钱，背面是不是有字' },
      { who: 3, text: '多翻两下看看，大仙牌子后面一般藏着实话' },
      { who: 14, text: '前排瓜子已备好' },
    ],
  },
  {
    weather: 'rain',
    lines: [
      { who: 7, text: '外面这雨下得有点烦人，圣诞夜还想出门走走呢' },
      { who: 10, text: '让大仙揉揉水晶球看一眼？' },
      { who: 1, text: '说不定喊一句真就停雨下雪了' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 15, text: '我学物理的，本来随便划进来看看，结果看了十分钟' },
      { who: 12, text: '别急着走，待会儿大仙现场画符字挺帅的' },
      { who: 6, text: '大仙摇一签呗，我今晚吃不吃宵夜全看这支签' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 8, text: '冬天好想去瑞士看雪山啊' },
      { who: 11, text: '去洛杉矶晒太阳吹海风也行，只要别在工位' },
      { who: 5, text: '桌角那只戴墨镜的小红猪怎么那么拽' },
    ],
  },
  {
    weather: 'snow',
    lines: [
      { who: 16, text: '外面真下雪了，配这月亮挺好看的' },
      { who: 13, text: '刚才喊停雨那一下我真起鸡皮疙瘩了' },
      { who: 18, text: '这氛围绝了，舍不得划走' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 16, text: '大仙刚才是不是偷偷斜眼看弹幕了' },
      { who: 0, text: '戳一下兔耳朵试试，会弹的' },
      { who: 9, text: '别乱戳眼镜，歪了又要推眼镜装高人了' },
    ],
  },
];

export const AMBIENT_LINES_RAIN = [
  '圣诞夜怎么还下雨了，大仙算算什么时候停呗',
  '听着雨声看大仙直播居然有点解压',
  '大仙摇一下签筒看看今晚运势',
  '前排打卡，热红酒倒好了',
  '大仙桌上的红猪摆件怎么也在盯着我看',
  '外面雨下得啪啪响，真能喊停吗',
  '刚进来，桌上那只小红猪能点不',
  '蹲个连麦看大仙算卦',
];

export const AMBIENT_LINES_SNOW = [
  '真下雪了，窗外月亮好亮',
  '刚才那波喊停雨有点东西',
  '雪夜配灯笼加一只戴眼镜兔子，挺奇妙的组合',
  '雪飘起来氛围一下就对了',
  '谭道友今天嘴挺碎，大仙今晚可得护着行规',
  '刚推眼镜那一下帅的',
  '大仙今晚状态在线啊',
  '这直播间看着莫名开心',
];

export const AMBIENT_LINES_FINALE = [
  '窗外这雪山极光真好看',
  '圣诞快乐大仙，明年继续发财',
  '看到桌上的蛋糕了，大仙先吃第一口',
  '这趟看下来太值了',
  '圣诞快乐，新的一年顺顺利利',
  '明年圣诞还来蹲直播',
];

export const AMBIENT_LINES_TAN_MUTED = [
  '谭道友还在小黑屋里干瞪眼呢',
  '榜一被封嘴以后清净多了',
  '估计憋不住又要刷礼物抗议了',
];

export const AMBIENT_LINES_TAN_SEALED = [
  '黄符糊脑门上太好笑了',
  '这符居然真能管住谭道友的嘴',
  '大仙给我闹钟也画一张呗',
];

export const AMBIENT_LINES_CALLER_REACTION = [
  '屏住呼吸，看大仙怎么套话',
  '感觉这题有点意思',
  '坐等关磨砂揭晓',
  '大仙稳住，别翻车啊',
];

export const JOIN_NOTICES = [
  '走进了直播间',
  '端着热红酒进了直播间',
  '摸鱼溜进了直播间',
  '抱着小板凳来围观了',
  '裹着毛毯进了直播间',
  '点进了圣诞特别场',
];

export const FORTUNE_STICKS: FortuneStick[] = [
  {
    rank: '上上签',
    title: '去吃顿好的',
    verse: '卦象说你现在缺的不是缘分，是一顿热乎的好吃的。',
    vibe: 'lucky',
  },
  {
    rank: '猪神签',
    title: '小红猪护体',
    verse: '今天少点迷之自信，顺着直觉反着挑，反而避坑。',
    vibe: 'piggy',
  },
  {
    rank: '发财签',
    title: '俗钱进门',
    verse: '嘴上说着拿走拿走，口袋已经很诚实地张开了。',
    vibe: 'money',
  },
  {
    rank: '远行签',
    title: '雪山与海风',
    verse: '不管是看雪还是看海，很快有趟说走就走的远门。',
    vibe: 'travel',
  },
  {
    rank: '稳妥签',
    title: '推眼镜即稳',
    verse: '天机不多说，推一下眼镜基本就稳了一半。',
    vibe: 'chaos',
  },
  {
    rank: '治杠签',
    title: '专治嘴硬',
    verse: '今晚宜立新行规，谁敢挑刺罚交热奶茶一杯。',
    vibe: 'chaos',
  },
  {
    rank: '翻盘签',
    title: '柠檬猪现身',
    verse: '前面就算连偏五回，下一把照样能一次翻回来。',
    vibe: 'piggy',
  },
];

export const REGULAR_CALLERS: CallerRequest[] = [
  {
    id: 'fish',
    name: '小鱼干不加辣',
    tag: '盲猜穿啥',
    teaser: '开了磨砂镜头，大仙猜猜我今天穿什么颜色？',
    priority: 1,
  },
  {
    id: 'skeptic',
    name: '物理系阿哲',
    tag: '猜杯中物',
    teaser: '不锈钢保温杯里藏了样东西，大仙直接盲猜，中了刷火箭。',
    priority: 2,
  },
  {
    id: 'bicker',
    name: '熬夜冠军小王',
    tag: '宿舍橘子案',
    teaser: '最后一只圣诞橘子没了，大仙帮我猜猜到底是谁吃的？',
    priority: 3,
  },
  {
    id: 'worker',
    name: '钱包在哭',
    tag: '公司抽奖',
    teaser: '公司圣诞抽奖马上开了，大仙帮我算算能不能中。',
    priority: 4,
  },
  {
    id: 'traveler',
    name: '想逃去过冬',
    tag: '远行指路',
    teaser: '年假纠结去洛杉矶、伦敦还是瑞士，大仙帮我选一个。',
    priority: 5,
  },
  {
    id: 'veteran',
    name: '锦鲤转发专业户',
    tag: '给猫起名',
    teaser: '明年要养只胖小猫，请大仙给赐个响亮名字。',
    priority: 6,
  },
];

export const TAN_BLIND_REQUEST: CallerRequest = {
  id: 'tan_blind_test',
  name: '谭道友',
  tag: '正面盲猜考',
  teaser: '光猜路人不算数，来猜猜我现在啥姿势、朝哪边、手里干嘛。',
  isVip: true,
  isTan: true,
  priority: 10,
};

export const TAN_PIGGY_REQUEST: CallerRequest = {
  id: 'tan_piggy_duel',
  name: '谭道友',
  tag: '每日猜猪',
  teaser: '六个盲盒锁好了，来抓小红猪和柠檬猪。',
  isVip: true,
  isTan: true,
  priority: 11,
};

export const TAN_FINALE_REQUEST: CallerRequest = {
  id: 'tandaoyou',
  name: '谭道友',
  tag: '压轴自算',
  teaser: '替大家算了一晚上，给自己算一趟出门玩吧。',
  isVip: true,
  isTan: true,
  priority: 99,
};

export const PRESET_CUSTOM_RULES = [
  '不许再提小红猪黑历史',
  '发言先夸一句大仙英明',
  '拆台一次罚交热奶茶',
  '不许说大仙字迹像密码',
];

export function rollFishSecret(): LockedFishSecret {
  // Keep only modest winter outfits matched to the actual reveal artwork (white / green / blue);
  // red remains freely guessable as a valid miss!
  const presets: LockedFishSecret[] = [
    {
      color: '奶白色毛绒小熊睡衣',
      colorCanon: 'white',
      outfitCanon: 'hoodie',
      colorHex: '#f1ece2',
      posture: '盘腿窝在沙发床垫里托腮坐着',
      postureCanon: 'crossleg',
      facing: '面朝正前方看镜头',
      facingCanon: 'front',
    },
    {
      color: '绿色星星绒睡衣',
      colorCanon: 'green',
      outfitCanon: 'pajamas',
      colorHex: '#2b9348',
      posture: '盘腿窝在扶手沙发里坐着',
      postureCanon: 'crossleg',
      facing: '面朝正前方看镜头',
      facingCanon: 'front',
    },
    {
      color: '深蓝色厚羽绒外套',
      colorCanon: 'blue',
      outfitCanon: 'coat',
      colorHex: '#275dad',
      posture: '坐在木桌前单手托腮',
      postureCanon: 'leaning',
      facing: '面朝正前方看镜头',
      facingCanon: 'front',
    },
  ];
  return { ...presets[Math.floor(Math.random() * presets.length)] };
}

export function rollTanBlindSecret(): LockedTanBlindSecret {
  const presets: LockedTanBlindSecret[] = [
    {
      photoKey: 'sweet_potato',
      posture: '盘腿缩在转椅上',
      postureCanon: 'crossleg',
      facing: '侧对着暖黄台灯',
      facingCanon: 'lamp',
      activity: '偷偷啃热烤红薯',
      activityCanon: 'sweet_potato',
      activityEmoji: '🍠',
      clues: {
        posture: '（转椅吱呀转了半圈）两只脚都缩到椅面上了，地板太凉。',
        facing: '（光线暖暖的）我歪着头靠近右边那盏小暖灯，照得脸发黄。',
        activity: '（轻轻吹了口气，纸袋窸窣响）有点烫嘴，香得我差点忘看弹幕。',
        sound: '（塑料袋和小口呼气声）可不是瓜子，剥开皮冒热气的那种。',
      },
    },
    {
      photoKey: 'spin_pen',
      posture: '趴在桌上单手托腮',
      postureCanon: 'leaning',
      facing: '半转身靠着雪夜窗边',
      facingCanon: 'window',
      activity: '手里一直转黑笔',
      activityCanon: 'spin_pen',
      activityEmoji: '🖊️',
      clues: {
        posture: '（手肘抵在桌沿）半趴在桌上撑着下巴，看你还能编出什么花。',
        facing: '（玻璃上隐约有冷蓝反光）侧着身子靠窗坐，外面雪都快落窗沿了。',
        activity: '（咔哒一声掉桌上又捡起）右手闲不住，一直在指缝里转细长玩意儿。',
        sound: '（轻微塑料敲桌面声）刚手滑转飞了一次，别笑。',
      },
    },
    {
      photoKey: 'milk_tea',
      posture: '翘着二郎腿靠椅子',
      postureCanon: 'crossed_knee',
      facing: '侧身对着书架那边',
      facingCanon: 'bookshelf',
      activity: '双手捧着热珍珠奶茶',
      activityCanon: 'milk_tea',
      activityEmoji: '🧋',
      clues: {
        posture: '（鞋尖晃了两下）一条腿搭在另一条腿上，舒服得很。',
        facing: '（身旁一排书脊）没正对屏幕，稍微侧向旁边那排书架。',
        activity: '（吸管搅了两下冰/热杯盖）两只手捧着热乎甜的，三分糖去冰。',
        sound: '（微微咕噜吸管声）大冬天不捧一杯怎么当场控。',
      },
    },
    {
      photoKey: 'coffee_mug',
      posture: '端端正正坐在电脑前',
      postureCanon: 'upright',
      facing: '正对着发光显示器',
      facingCanon: 'monitor',
      activity: '端着热咖啡杯看播',
      activityCanon: 'coffee_mug',
      activityEmoji: '☕',
      clues: {
        posture: '（坐姿难得老实）腰杆挺直老老实实坐椅子上，没瘫也没翘腿。',
        facing: '（屏幕微光映在眼镜上）正脸冲着电脑显示器，一眼不错盯你直播间。',
        activity: '（陶瓷杯轻轻碰了桌垫）手里握着个暖烘烘的陶瓷马克杯，提神用的。',
        sound: '（轻轻啜饮一口）苦香苦香的，喝完好继续给你记小本本。',
      },
    },
  ];
  return { ...presets[Math.floor(Math.random() * presets.length)] };
}

export function rollWorkerSecret(): LockedWorkerSecret {
  const pool: LockedWorkerSecret[] = [
    { prize: '特等奖：带薪休假一周', tier: 'jackpot' },
    { prize: '二等奖：火锅双人券', tier: 'mid' },
    { prize: '三等奖：圣诞暖手宝', tier: 'mid' },
    { prize: '安慰奖：大蒜味护手霜', tier: 'gag' },
    { prize: '老板现场画的大饼一张', tier: 'gag' },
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
        sound: '晃两下有冰块撞杯壁的咔哒声，边上好像还闷着一小块软东西。',
        smell: '有点苦味，混着一股烤焦的甜香。',
        temp: '杯底冰凉，上半截反倒带点余温。',
        weight: '拿在手里沉甸甸的，不止一样东西。',
        edible: '能吃也能喝，一冷一热配一块儿的。',
        redHerring: '反正不是普通白开水。',
      },
    },
    {
      item: '热红酒加肉桂棒',
      canon: 'mulled_wine',
      emoji: '🍷',
      clues: {
        sound: '摇起来全是液体晃荡声，偶尔有根硬细条轻敲杯壁。',
        smell: '拧开一条缝就能闻到甜橙、肉桂和一点酒香。',
        temp: '隔着杯身摸着暖烘烘的。',
        weight: '大半杯液体，挺有分量。',
        edible: '圣诞夜挺应景的热饮，喝完脸容易热。',
        redHerring: '颜色挺深，不过真不是可乐。',
      },
    },
    {
      item: '昨晚剩的半碗螺蛳粉',
      canon: 'luosifen',
      emoji: '🍜',
      clues: {
        sound: '晃起来闷闷的，听着既有汤又有缠一块儿的东西。',
        smell: '盖子我只敢拧开一条缝，味道太冲，怕屋里散不掉。',
        temp: '刚微波炉热过，现在还烫手。',
        weight: '特别沉，快装满了。',
        edible: '能吃，有人爱得不行，有人闻一下就想跑。',
        redHerring: '不是榴莲，但味道不输榴莲。',
      },
    },
    {
      item: '一只蜷着睡觉的橘猫手办',
      canon: 'cat_figure',
      emoji: '🐱',
      clues: {
        sound: '轻轻一晃是咚咚的实心硬响，一滴水没有。',
        smell: '没食物味，就一点点刚拆盒的塑料味。',
        temp: '常温，跟屋里温度一样。',
        weight: '偏轻，重心都在底部那一小坨。',
        edible: '不能吃，谁说保温杯里只能装吃的。',
        redHerring: '圆滚滚的，但不是鸡蛋。',
      },
    },
    {
      item: '塞满薄荷糖的铁盒',
      canon: 'candy_tin',
      emoji: '🍬',
      clues: {
        sound: '一晃哗啦啦响，像一堆小颗粒撞金属。',
        smell: '凑近闻有点凉丝丝的甜味，挺提神。',
        temp: '摸着偏凉，绝对不是热饮。',
        weight: '不算重，里面零碎颗粒挺多。',
        edible: '能吃，一次吃一颗提神的小零嘴。',
        redHerring: '听着像硬币罐，其实不是钱。',
      },
    },
    {
      item: '空的，啥也没装',
      canon: 'empty',
      emoji: '💨',
      clues: {
        sound: '敲一下杯身回音很空，里面啥响动没有。',
        smell: '啥味儿没有。',
        temp: '就是室温，不冷不热。',
        weight: '轻得离谱，跟没拿一样。',
        edible: '你要是非算喝西北风，那也行吧。',
        redHerring: '我刚才故意装得捧得很稳，其实纯演的。',
      },
    },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function rollBickerSecret(): LockedBickerSecret {
  const pool: LockedBickerSecret[] = [
    {
      culprit: 'roommate',
      culpritLabel: '室友偷吃的',
      truthLine: '他刚才自己说漏了那橘子本来就酸，抽屉角还压着两片刚剥的橘子皮。',
      roommateDefense: '@熬夜冠军小王 别乱赖我啊，昨晚十一点我才从实验室回来，你窗户不也没扣严吗？',
      clues: {
        location: '昨晚十点放靠窗书桌的白盘子里，今早盘子空了，旁边多出一张室友的草稿纸。',
        timeline: '室友说十一点才回，可十点半门口好像响过钥匙声；不过我当时戴耳机没看。',
        window: '窗户留了一指宽透气缝，纱窗看着完好，没啥动物抓痕。',
        trash: '我床边垃圾桶里全是纸巾没果皮；室友那个带盖小垃圾桶刚换了新袋子。',
        smell: '屋里淡淡有点橘子味，室友说是橙花护手霜，可味道是从他抽屉缝飘出来的。',
        roommateSlip: '@熬夜冠军小王 谁稀罕你那颗又皱又酸的橘子——诶我是看外表猜它酸的！',
      },
    },
    {
      culprit: 'self',
      culpritLabel: '你自己半夜迷糊吃的',
      truthLine: '你自己床边垃圾桶最底层纸团下面藏着一圈新鲜橘子皮，大拇指缝还沾着点黄印。',
      roommateDefense: '@熬夜冠军小王 昨晚十点阳台确实晃过猫影，但凌晨两点是谁在被窝里剥东西？',
      clues: {
        location: '昨晚放离我床头两步远的书桌盘子里，今早盘子摆得端端正正，一点没动过。',
        timeline: '室友十点半就戴耳塞打呼了；我半夜两点醒来迷迷糊糊刷了会儿手机又睡着了。',
        window: '室友说十点在阳台见过猫，但我刚拉了下插销，窗户和纱窗扣得严严实实。',
        trash: '表面看俩垃圾桶都挺干净……等等，扒开我自己床边废纸团最底层，压着一小块湿润的橙色果皮。',
        smell: '室友手上只有肥皂味；我闻了下自己右手大拇指，居然真有点橘子甜味。',
        roommateSlip: '@熬夜冠军小王 我真戴耳塞睡死了，你先翻翻自己床边垃圾桶底层吧。',
      },
    },
    {
      culprit: 'cat',
      culpritLabel: '窗台野猫顺走的',
      truthLine: '纱窗下角从外面顶开了一掌宽的缝，阳台栏杆还留着泥印和一撮橘白猫毛。',
      roommateDefense: '@熬夜冠军小王 冤枉，我涂的是柑橘护手霜，而且昨晚咱俩不都听见窗台啪嗒响了一下吗？',
      clues: {
        location: '昨晚放紧贴阳台的书桌白盘子里，今早盘子被拱偏了半截，桌沿沾了点灰土。',
        timeline: '室友确实十一点回来喊过口渴，但零点左右咱俩戴耳机时，阳台外好像有东西轻跳下来。',
        window: '猛一看窗户关着，凑近摸纱窗最底下——被从外面顶开了一巴掌宽的缝，窗台有点泥印。',
        trash: '两个垃圾桶全翻到底了，半片橘子皮都没找着。',
        smell: '室友举着柑橘护手霜给我看了，屋里没剥橘子的汁水味，反倒阳台栏杆挂着撮毛。',
        roommateSlip: '@熬夜冠军小王 真不是我，护手霜我都举镜头前了，你去摸摸纱窗底角是不是松了。',
      },
    },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

export const PIGGY_DECOYS = [
  { name: '摸鱼猪', line: '正戴耳机摸鱼呢，不是它。', icon: '🎧🐷' },
  { name: '干饭猪', line: '刚啃完烤红薯，不是它。', icon: '🍠🐷' },
  { name: '熬夜猪', line: '顶着黑眼圈劝你早睡，不是它。', icon: '🌙🐷' },
  { name: '自拍猪', line: '举着自拍杆抢镜呢，不是它。', icon: '📸🐷' },
  { name: '画饼猪', line: '举着一张大饼，不是它。', icon: '🫓🐷' },
];

export const WISH_DESTINATIONS = [
  {
    id: 'swiss_town' as JourneyStopId,
    name: '瑞士 · 阿尔卑斯雪夜',
    scene: 'alps_finale' as const,
    blessing: '愿新的一年有雪山、有明月，也有自由的风。',
  },
  {
    id: 'la' as JourneyStopId,
    name: '洛杉矶 · 落日晚风',
    scene: 'la_sunset' as const,
    blessing: '愿新的一年多见几次好看的日落，天天开心。',
  },
  {
    id: 'london' as JourneyStopId,
    name: '伦敦 · 星夜灯火',
    scene: 'london_lights' as const,
    blessing: '愿新的一年少淋烦心雨，转角都是好天气。',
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
    city: '洛杉矶 · 圣莫尼卡',
    subtitle: '海滨栈道 · 落日晚风',
    image: './assets/journey_la.jpg',
    windowScene: 'la_sunset',
    actionLabel: '🎡 预测晚霞 & 点亮摩天轮',
    actionHint: '点一下摩天轮，看看今晚晚霞什么色。',
    daxianIntro: '落地洛杉矶了，这海风吹得耳朵直晃。',
    tanIntro: '信号挺稳。先猜猜今晚晚霞啥颜色，顺手把摩天轮点亮。',
    interactDaxianLine: '摩天轮亮了，这片日落确实值回机票。',
    interactTanLine: '明信片存好了，走，去下一站。',
    postcardCaption: '圣莫尼卡栈道吹过一阵晚风',
    blessing: '愿每一次出发都轻松自在。',
    chatBurst: ['真飞到洛杉矶开外景了', '这落日颜色真好看', '大仙耳朵被海风吹歪了'],
  },
  london: {
    id: 'london',
    city: '伦敦 · 雪夜书店',
    subtitle: '古董书店与大本钟',
    image: './assets/journey_london.jpg',
    windowScene: 'london_lights',
    actionLabel: '🔔 推开书店门',
    actionHint: '看看雪夜书店里留着什么签文。',
    daxianIntro: '落地伦敦了，居然没下雨，飘着小雪。',
    tanIntro: '路边那家书店还亮着灯，进去逛两眼。',
    interactDaxianLine: '大本钟刚好整点，签文还挺顺耳。',
    interactTanLine: '可以，继续往雪山那边飞吧。',
    postcardCaption: '雪夜伦敦书店偶遇一张好签',
    blessing: '愿微凉的夜晚总有亮灯的街角。',
    chatBurst: ['这书店像电影里的', '大本钟响了', '雪下得刚刚好'],
  },
  swiss_town: {
    id: 'swiss_town',
    city: '瑞士 · 雪夜小镇',
    subtitle: '圣诞市集与雪山脚下',
    image: './assets/journey_swiss_town.jpg',
    windowScene: 'alps_finale',
    actionLabel: '🛷 挑纪念品 & 校准坐标',
    actionHint: '挑一件带去雪山的纪念品。',
    daxianIntro: '传送偏了五公里，直接落进山脚圣诞市集了。',
    tanIntro: '这次国家倒是对了。顺手挑件纪念品再上山。',
    interactDaxianLine: '东西收好了，准备上雪山。',
    interactTanLine: '行，这件我帮你收着，待会儿有用。',
    postcardCaption: '意外落脚雪山脚下的圣诞市集',
    blessing: '愿绕一点路也能撞见小惊喜。',
    chatBurst: ['木屋配大雪好童话', '带杯热红酒回来啊', '传送居然挺会挑地方'],
  },
  alps: {
    id: 'alps',
    city: '瑞士 · 阿尔卑斯山巅',
    subtitle: '雪山明月与露台',
    image: './assets/journey_alps.jpg',
    windowScene: 'alps_finale',
    actionLabel: '✨ 看雪山夜空',
    actionHint: '抬头看看今晚的月亮和星空。',
    daxianIntro: '到了，山顶的月亮比想象中还亮。',
    tanIntro: '今晚折腾得差不多了，好好看看这片雪夜吧。',
    interactDaxianLine: '圣诞快乐，明年继续自在开心。',
    interactTanLine: '蛋糕在屋里等着呢。',
    postcardCaption: '阿尔卑斯雪夜下的圣诞时刻',
    blessing: '愿雪山、明月与花开，都在前方的路上。',
    chatBurst: ['太好看了', '圣诞快乐大仙', '这一晚过得真开心'],
  },
};
