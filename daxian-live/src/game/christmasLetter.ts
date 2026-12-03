/**
 * 第六幕尾声 · 专属圣诞来信（独立可编辑文本文件）
 *
 * 你可以随时直接修改下面 `CHRISTMAS_LETTER` 里的标题、称呼、正文段落、落款和日期，
 * 保存后游戏内第六幕与第七幕生涯档案会自动同步显示，不设强制回复。
 */
export interface ChristmasLetterConfig {
  envelopeLabel: string;
  title: string;
  salutation: string;
  paragraphs: string[];
  closing: string;
  signature: string;
  date: string;
}

export const CHRISTMAS_LETTER: ChristmasLetterConfig = {
  envelopeLabel: '一封留给笑死了大仙的圣诞来信',
  title: '致：今晚刚从雪山飞回来的笑死了大仙',
  salutation: '大仙，圣诞快乐：',
  paragraphs: [
    '从直播间桌前那几件法器开始，到洛杉矶吹着海风瞎找小红猪，再到瑞士雪夜里晃着水晶球坐上雪山火车，这一趟折腾得挺热闹，也挺开心。',
    '刚才那棵粒子圣诞树上挂着的每一个小物件，其实都是今晚一路攒下来的——画歪了也照样好使的亲笔符、嘴硬圆场顺手收来的俗钱、还有切得厚薄不均的那块草莓蛋糕。',
    '冬夜很长，不过只要愿意推开窗，雪总是会化，花也总会顺着走过的地方慢慢开出来。',
    '新的一年不用一直绷着当什么无所不知的大仙，偶尔算不准、偶尔想偷懒出去吹吹风也没关系。愿你每天都吃得香、睡得稳，想去哪都能说走就走。',
  ],
  closing: '祝你 2026 圣诞快乐，岁岁松弛，花开常在。',
  signature: '—— 一直在直播间前排看你整活的朋友',
  date: '2026 年 12 月 25 日 · 阿尔卑斯山谷',
};
