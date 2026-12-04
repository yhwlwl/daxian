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
  title: '致：今晚来到雪山的笑死了大仙',
  salutation: '大仙，圣诞快乐：',
  paragraphs: [
    '从直播间桌前那几件法器开始，到洛杉矶吹一阵海风，再坐上穿过瑞士雪夜的列车，这一趟折腾得挺热闹，也挺开心。',
    '亲手画的符跟着我们走了这么远，最后把雪山夜空也照亮了。小红猪居然也一路跟到了木屋，连桌上的草莓蛋糕都没放过。',
    '冬夜很长，不过只要愿意推开窗，雪总是会化，花也总会顺着走过的地方慢慢开出来。',
    '新的一年不用一直绷着当什么无所不知的大仙，偶尔算不准、偶尔想偷懒出去吹吹风也没关系。愿你每天都吃得香、睡得稳，想去哪都能说走就走。',
  ],
  closing: '祝你 2026 圣诞快乐，岁岁松弛，花开常在。',
  signature: '—— 一直在直播间前排看你整活的朋友',
  date: '2026 年 12 月 25 日 · 阿尔卑斯山谷',
};
