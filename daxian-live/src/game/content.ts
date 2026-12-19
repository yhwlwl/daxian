import {
  CallerRequest,
  FortuneStick,
  JourneyStopId,
  LockedBickerSecret,
  LockedChoiceDivineSecret,
  LockedFishSecret,
  LockedGiftBoxSecret,
  LockedReverseQuizSecret,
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
  {
    weather: 'rain',
    lines: [
      { who: 11, text: '热红酒续第二杯了，听窗外雨点看大仙摇签挺舒服' },
      { who: 12, text: '桌角那只小红猪看着老实，我总觉得它惦记着吃的' },
      { who: 4, text: '别提了，上次看到它偷溜过去抢饺子笑得我差点呛着' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 14, text: '候麦席人越来越多了，大仙想接哪个接哪个挺自在' },
      { who: 2, text: '我刚看有人想让大仙帮挑夜宵，还有人要反过来考大仙' },
      { who: 17, text: '砂糖橘已经剥好两盘，随时准备看下一位乐子' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 18, text: '两点还不睡的集合了，大仙直播间比咖啡提神' },
      { who: 3, text: '你们发现没，谭道友嘴上拆台，大伙真起哄他又帮着控场' },
      { who: 15, text: '经典嘴硬房管，建议大仙画张符先备着' },
    ],
  },
  {
    weather: 'snow',
    lines: [
      { who: 8, text: '窗外雪飘起来以后，整个直播间灯光都变得像圣诞童话了' },
      { who: 17, text: '大仙这波唤雪直接封神，我要把这屏截下来当壁纸' },
      { who: 2, text: '雪夜配热奶茶再看大仙算一卦，今年圣诞圆满了' },
    ],
  },
  {
    weather: 'any',
    lines: [
      { who: 6, text: '半夜好饿，有没有人跟我一样看大仙看馋热饺子了' },
      { who: 5, text: '别说了，我在被窝里已经被香迷糊了' },
      { who: 10, text: '让大仙罚榜一交一盘热饺子大伙一起云吃哈哈' },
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
    teaser: '开了磨砂镜头，大仙猜猜我今天穿什么颜色和姿势？',
    priority: 1,
  },
  {
    id: 'skeptic',
    name: '物理系阿哲',
    tag: '猜杯中物',
    teaser: '不锈钢保温杯里藏了样东西，大仙探线索或盲猜，中了刷火箭。',
    priority: 2,
  },
  {
    id: 'bicker',
    name: '熬夜冠军小王',
    tag: '宿舍橘子案',
    teaser: '最后一只圣诞橘子没了，大仙帮我听双方辩解断个案！',
    priority: 3,
  },
  {
    id: 'worker',
    name: '钱包在哭',
    tag: '公司抽奖',
    teaser: '公司圣诞抽奖马上开了，大仙帮我算算今晚能不能中。',
    priority: 4,
  },
  {
    id: 'traveler',
    name: '想逃去过冬',
    tag: '远行指路',
    teaser: '年假纠结去洛杉矶、伦敦还是瑞士，大仙帮我拍板。',
    priority: 5,
  },
  {
    id: 'veteran',
    name: '锦鲤转发专业户',
    tag: '给猫起名',
    teaser: '明年要养只胖小猫，请大仙给赐个响亮名字。',
    priority: 6,
  },
  {
    id: 'gift_box',
    name: '拆礼物犹豫症·阿琳',
    tag: '奇怪礼物盲猜',
    teaser: '收到损友寄来的奇怪圣诞礼盒，晃起来怪怪的，帮我盲猜是啥！',
    priority: 7,
  },
  {
    id: 'choice_divine',
    name: '纠结星人小周',
    tag: '二选一占卜',
    teaser: '今晚有两个安排纠结死了，求大仙凭感觉帮我二选一！',
    priority: 8,
  },
  {
    id: 'reverse_quiz',
    name: '脑洞观众大白',
    tag: '反向猜大仙',
    teaser: '换大仙藏一样法宝，我来问线索反猜大仙手里拿的是啥！',
    priority: 9,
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
  // Single source of truth matched 1:1 to public/assets/callers/fish_{red,white,green,blue}.jpg
  const presets: LockedFishSecret[] = [
    {
      color: '大红色雪花麋鹿圣诞毛衣',
      colorCanon: 'red',
      outfitCanon: 'sweater',
      colorHex: '#b9262c',
      posture: '窝在棕色沙发里耸肩笑着坐着',
      postureCanon: 'crossleg',
      facing: '面对镜头，右手边亮着暖黄台灯',
      facingCanon: 'lamp',
      gesture: '双肩微微缩着，吐着小舌头笑',
      backdrop: '暖色沙发、红果插花、雪夜窗景',
      promptQuestion: '大仙晚上好，我开了磨砂镜头！你先问问屋里感觉，或者直接猜我穿啥颜色的衣服？',
      clues: {
        clothes: '是件针织毛线衫，胸前织着雪花和小麋鹿，过节气氛挺足的～',
        posture: '我窝在棕色沙发里坐着呢，手没托腮，肩膀微微缩着挺暖和。',
        light: '右手边有盏暖黄台灯和一小瓶红果插花，身后是飘雪的木格子窗。',
        colorTone: '衣服色调挺鲜明喜庆的，一眼就能看出来的那种，不是素白也不是暗蓝。',
      },
    },
    {
      color: '奶白色毛绒小熊睡衣',
      colorCanon: 'white',
      outfitCanon: 'hoodie',
      colorHex: '#f1ece2',
      posture: '盘腿窝在毛绒大床上单手托腮坐着',
      postureCanon: 'crossleg',
      facing: '面朝正前方，背后是雪窗和小灯串',
      facingCanon: 'window',
      gesture: '右手托着脸颊，戴着小金鱼发卡',
      backdrop: '满床毛绒抱枕、格子枕头、床头小灯屋',
      promptQuestion: '大仙晚上好，磨砂拉上啦！你可以问衣服材质或姿势，也可以直接盲猜我穿的啥色和啥姿势！',
      clues: {
        clothes: '毛茸茸的连帽居家睡衣，带两个毛球抽绳，胸口还绣着只小熊。',
        posture: '盘着腿窝在一堆软乎乎的毛绒抱枕里，单手托着脸看你直播呢。',
        light: '身后是飘雪窗户和床头一串暖光小灯泡，旁边摆着发光小木屋。',
        colorTone: '衣服是特别温柔素净的浅色系，和床上毛毯差不多一个调调。',
      },
    },
    {
      color: '浅绿色星星绒面睡衣',
      colorCanon: 'green',
      outfitCanon: 'pajamas',
      colorHex: '#2b9348',
      posture: '盘腿窝在棕色扶手沙发里双手放膝盖',
      postureCanon: 'crossleg',
      facing: '面朝镜头，右手边是台灯与书架',
      facingCanon: 'lamp',
      gesture: '双手乖乖并排放在膝盖上，穿着厚针织袜',
      backdrop: '单人棕沙发、格子靠枕、米白针织披毯',
      promptQuestion: '大仙晚上好，我开了磨砂镜头～猜猜我身上这件居家服是啥颜色，顺便能蒙中姿势更厉害！',
      clues: {
        clothes: '软乎乎的翻领扣子绒面睡衣，上面印满了浅黄色的小星星。',
        posture: '盘着腿缩在扶手沙发里，两只手老老实实搭在膝盖上，穿着厚毛线袜。',
        light: '右边桌上立着暖黄台灯，背后左边是雪夜木窗，沙发扶手搭着米色针织毯。',
        colorTone: '衣服颜色挺清新跳脱的，带点自然生机感，反正不是圣诞红也不是深暗色。',
      },
    },
    {
      color: '深蓝色菱格厚羽绒外套',
      colorCanon: 'blue',
      outfitCanon: 'coat',
      colorHex: '#275dad',
      posture: '靠在木书桌前单手托腮前倾',
      postureCanon: 'leaning',
      facing: '正对着镜头，背后是拱形大雪窗',
      facingCanon: 'front',
      gesture: '右手撑着脸颊，前臂搭在原木桌面上',
      backdrop: '拱形彩灯大窗、木质书桌、后方书架台灯',
      promptQuestion: '大仙晚上好！刚回来连羽绒服都没脱就开了磨砂，大仙猜猜我这外套啥颜色、什么姿势？',
      clues: {
        clothes: '穿得最厚实，是件菱格带拉链和毛绒翻领的冬日外套，里面叠穿了针织毛衣。',
        posture: '我没窝在床或沙发上，而是上半身前倾趴靠在木书桌前，单手托着下巴呢。',
        light: '背后是一扇挂满暖灯串的拱形雪景窗，右手边是书架和暖黄小灯。',
        colorTone: '外套是沉稳耐看的深冷色系，和夜空有点接近，不刺眼。',
      },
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
        activity: '（吸管搅了两下杯盖）两只手捧着热乎甜的，三分糖去冰。',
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
    { prize: '特等奖：年度双人温泉酒店券', tier: 'jackpot' },
    { prize: '二等奖：火锅双人霸王餐券', tier: 'mid' },
    { prize: '三等奖：圣诞暖手宝礼盒', tier: 'mid' },
    { prize: '安慰奖：大蒜味护手霜', tier: 'gag' },
    { prize: '老板现场画的大饼一张', tier: 'gag' },
    { prize: '谢谢惠顾 · 附赠老板励志明信片', tier: 'gag' },
  ];
  return { ...pool[Math.floor(Math.random() * pool.length)] };
}

export function rollGiftBoxSecret(): LockedGiftBoxSecret {
  const pool: LockedGiftBoxSecret[] = [
    {
      canon: 'hot_water_bag',
      item: '毛绒招财猫热水袋',
      emoji: '🔥',
      wrapperDesc: '包得像个鼓囊囊的大方枕头，还系了根红丝带',
      senderNote: '卡片写着：冬天暖手别老喊冷，记得灌热水别直接啃！',
      clues: {
        sound: '晃起来几乎没响声，只有拉链头偶尔轻碰一下塑料盖。',
        weight: '还没灌水，轻飘飘的，捏起来软乎乎中间有点胶皮弹性。',
        shape: '扁扁方方的带毛绒外套，顶部好像摸得到一个圆拧盖。',
        smell: '一点新绒布和轻微橡胶味，绝对不是吃的。',
      },
      callbackLine: '【拆箱回访】大仙！我灌满热水抱怀里了，损友居然难得送了件真暖和的【毛绒招财猫热水袋】🔥 谢谢大仙陪我拆盲盒！',
    },
    {
      canon: 'mini_cymbal',
      item: '迷你桌面铜镲（助兴小锣）',
      emoji: '🥁',
      wrapperDesc: '扁圆的小礼盒，稍微一碰就发出清脆金属回音',
      senderNote: '卡片写着：以后讲冷笑话没人捧场时，自己敲两下！',
      clues: {
        sound: '稍微抖一下就“锵——”的一声，金属余音能绕屋三秒！',
        weight: '小小一盒但压手，金属质感很明显。',
        shape: '两片扁圆对称的硬片叠在一起，中间带个小绳扣。',
        smell: '淡淡金属味，凑近闻像铜器。',
      },
      callbackLine: '【拆箱回访】大仙笑死我了！刚给损友发语音敲了两下【迷你桌面铜镲】🥁，他问我是不是真准备去说相声了哈哈！',
    },
    {
      canon: 'cat_socks',
      item: '三双毛绒猫爪厚棉袜',
      emoji: '🧦',
      wrapperDesc: '软塌塌一个糖果卷造型，隔着包装袋能捏出小肉垫凸起',
      senderNote: '卡片写着：地板冰凉，套上它走路自带静音猫步！',
      clues: {
        sound: '怎么摇都悄无声息，连纸盒碰撞声都没有。',
        weight: '特别轻，拿在手里软绵绵的还能对折。',
        shape: '卷成三条长筒软布团，底部缝着一排立体软垫。',
        smell: '一股新棉织品的干净太阳味。',
      },
      callbackLine: '【拆箱回访】大仙！我立马穿上这三双【毛绒猫爪厚棉袜】🧦踩地毯了，底下真有粉色小肉垫，暖和到不想脱！',
    },
    {
      canon: 'brick_pillow',
      item: '超逼真红砖头大抱枕',
      emoji: '🧱',
      wrapperDesc: '四四方方沉甸甸的牛皮纸箱，外表画着“小心轻放”',
      senderNote: '卡片写着：谁惹你生气就拿它砸，绝不伤人还解压！',
      clues: {
        sound: '拍上去闷闷的噗噗声，完全不像硬砖头。',
        weight: '看着像块大板砖，拎起来却轻得离谱！',
        shape: '标准长方体棱角分明，但一按就能整个陷进去回弹。',
        smell: '就普通印染抱枕的棉絮味。',
      },
      callbackLine: '【拆箱回访】大仙！我举着【超逼真红砖头抱枕】🧱拍了张照吓得室友差点跳起来，哈哈哈哈圣诞最佳整蛊礼！',
    },
    {
      canon: 'onion_candle',
      item: '逼真紫洋葱造型香薰蜡烛',
      emoji: '🕯️',
      wrapperDesc: '包了好几层防震泡泡纸的圆筒礼盒，神秘兮兮的',
      senderNote: '卡片写着：别切它，点着了真不辣眼睛，反而香着呢！',
      clues: {
        sound: '敲起来闷实实的硬响，里面只有一根细棉线露在外头。',
        weight: '圆滚滚一颗，手感沉实微凉，像石蜡一样滑溜。',
        shape: '一头尖一头圆还带纹路，猛一看像厨房里滚出来的蔬菜。',
        smell: '凑近闻不是葱味，是雪松配柑橘的冬日暖香！',
      },
      callbackLine: '【拆箱回访】大仙！我妈刚才差点把这颗【紫洋葱香薰蜡烛】🕯️拿去炒菜了！点起来雪松橘子味超好闻！',
    },
  ];
  return { ...pool[Math.floor(Math.random() * pool.length)] };
}

export function rollChoiceDivineSecret(): LockedChoiceDivineSecret {
  const pool: LockedChoiceDivineSecret[] = [
    {
      variantId: 'hotpot_vs_dumpling',
      dilemma: '圣诞夜宵纠结死了：出门排一小时队吃热辣火锅，还是在家煮一锅三鲜热饺子配直播？',
      optionA: {
        key: 'A',
        label: '出门吃热辣火锅',
        keywords: ['火锅', '出门', '排队', '辣', '热辣'],
        callback: '【二选一回访】大仙神了！我听你的出门冲火锅，结果前面突然空出一桌免排队🍲，还白蹭了份圣诞小甜品！',
      },
      optionB: {
        key: 'B',
        label: '在家煮热饺子配直播',
        keywords: ['饺子', '在家', '煮', '回家', '宅'],
        callback: '【二选一回访】大仙英明！我听你的在家煮热饺子🥟，刚下锅外面雨就下大了，窝被窝吃饺子看播简直天堂！',
      },
    },
    {
      variantId: 'movie_vs_market',
      dilemma: '平安夜下半场二选一：窝沙发重温一部老圣诞电影，还是去广场圣诞市集逛逛凑热闹？',
      optionA: {
        key: 'A',
        label: '窝沙发看老圣诞电影',
        keywords: ['电影', '沙发', '重温', '老片', '看片'],
        callback: '【二选一回访】大仙选得太对了！窝沙发泡热可可看老电影🎬，整个人松弛下来，今年最舒服的一晚！',
      },
      optionB: {
        key: 'B',
        label: '去圣诞市集凑热闹',
        keywords: ['市集', '广场', '逛', '热闹', '出门'],
        callback: '【二选一回访】大仙！我去圣诞市集刚好撞上整点人工飘雪和免费热红酒试喝🍷，幸好听你出门了！',
      },
    },
    {
      variantId: 'save_vs_beach',
      dilemma: '攒了一小笔圣诞奖金：老老实实全存起来安心，还是抽一小部分订周末看海车票奖励自己？',
      optionA: {
        key: 'A',
        label: '先稳稳存起来',
        keywords: ['存', '存钱', '攒', '稳', '留着'],
        callback: '【二选一回访】大仙说得稳！我刚把钱转进定期存款，心里瞬间踏实了，准备先买杯热奶茶庆祝💰！',
      },
      optionB: {
        key: 'B',
        label: '订票去看一次海',
        keywords: ['海', '看海', '订票', '旅游', '车票', '奖励'],
        callback: '【二选一回访】大仙！我刷到一张特价海边往返票直接下单了🌊，感觉整个人都活过来了，谢大仙推一把！',
      },
    },
    {
      variantId: 'orange_cat_vs_ragdoll',
      dilemma: '准备明年领养小猫二选一：挑那只见人就贴贴的干饭橘猫，还是高冷仙气的蓝眼布偶猫？',
      optionA: {
        key: 'A',
        label: '粘人干饭大橘猫',
        keywords: ['橘猫', '大橘', '粘人', '干饭'],
        callback: '【二选一回访】大仙！我跟救助站敲定那只干饭橘猫啦🐱，视频里它听见塑料袋响直接翻肚皮，太招人喜欢了！',
      },
      optionB: {
        key: 'B',
        label: '高冷仙气蓝眼布偶',
        keywords: ['布偶', '高冷', '蓝眼', '仙气'],
        callback: '【二选一回访】大仙！去见那只布偶猫，它居然主动蹭了我裤脚🐱，外表高冷内心粘人，大仙眼光绝了！',
      },
    },
  ];
  return { ...pool[Math.floor(Math.random() * pool.length)] };
}

export function rollReverseQuizSecret(): LockedReverseQuizSecret {
  return {
    prompt: '大仙！总看你猜别人，这回换你偷偷从桌上选一样藏背后，由我来猜你拿的是啥！',
    options: [
      {
        id: 'dumpling',
        label: '热腾腾圣诞饺子',
        emoji: '🥟',
        hints: ['热乎的、能吃，桌角小红猪盯着它流口水', '白白胖胖弯弯的，刚出锅冒热气'],
      },
      {
        id: 'red_piggy',
        label: '墨镜小红猪摆件',
        emoji: '🐷',
        hints: ['圆滚滚粉红粉红的，戴着一副小墨镜', '不能吃，还会趁你不注意偷饺子'],
      },
      {
        id: 'lucky_stick',
        label: '上上签竹签',
        emoji: '🎋',
        hints: ['细细长长木头/竹子做的，摇签筒里刚跳出来的', '不能吃，上面刻着四个吉利大字'],
      },
      {
        id: 'sweet_potato',
        label: '香甜烤红薯',
        emoji: '🍠',
        hints: ['烫手又甜香，谭道友熬夜看播最爱偷啃的同款', '热乎能吃，剥开皮黄澄澄的'],
      },
    ],
  };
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
