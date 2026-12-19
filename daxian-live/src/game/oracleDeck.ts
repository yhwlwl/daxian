export const realms = [
  ['炼气',3,138,46,1],['筑基',5,165,40,1],['金丹',8,176,38,1],
  ['元婴',12,188,36,2],['化神',20,210,30,2],['渡劫',50,240,24,3]
] as const
export function grade(angle:number,width:number) {
  const distance = Math.abs(((angle%360+540)%360)-180)
  return distance<=width*.2+1e-9 ? 2 : distance<=width/2+1e-9 ? 1 : 0
}
// Both pointers share a clock. Every one or two outer turns both marks coincide.
export function twin(level:number, angle:number, width:number) {
  const ratio=level>=3?2:1.5
  const offset=angle*ratio
  const innerWidth=width*(ratio===2?1.65:1.28)
  return {offset:-offset,innerWidth,grade:Math.min(grade(angle,width),grade(offset,innerWidth))}
}
export function allowance(level:number, grades:number[]) {
  const rank = Math.floor(grades.reduce((a,b)=>a+b,0)/grades.length)
  return {rank, count:Math.min(realms[level][1]-1,rank+1)}
}
export const pick = <T>(items:readonly T[])=>items[Math.floor(Math.random()*items.length)]
export const viewers='只吃薯条 不加香菜 半夜偷菜 隔壁张天师 今天不上早八 蒜头王子 雪人怕冷 猪猪饲养员 会飞的鱼 再睡五分钟 兔子不吃草 全糖去冰 奶茶续命 禁止内卷 床头捉妖师'.split(' ')
export const palette=['朱红','湖蓝','松绿','藤紫','金黄','浅粉','雪白','橙色']
export const paints=['#ec5140','#4197db','#46b688','#a285df','#f9ce49','#ffaabe','#fff7e8','#ee8734']
type Kind='word'|'color'|'card'|'grid'|'number'
interface Question { kind:Kind; line:string; choices:string[] }
function deck(level:number) {
  const n=realms[level][1], out:Question[]=[]
  const numbers=Array.from({length:n},(_,i)=>String(i+1))
  function add(line:string,kind:Kind='number',choices=numbers){out.push({line,kind,choices})}
  function word(line:string,values:string){add(line,'word',values.split(' '))}
  if(level===0){
    word('我跟镜子猜拳，刚才出的啥？','石头 剪刀 布')
    word('企鹅来抢薯条，我藏哪儿了？','袖子 兜里 嘴里')
    word('墨镜丢了，监控拍到谁了？','小红猪 柠檬猪 我自己')
    word('我给室友托了个什么梦？','暴富 飞升 补考')
    word('雪人鼻子被吃了，原来是啥？','辣条 萝卜 烤肠')
    word('全寝都醒了，我设的啥铃声？','鸡叫 雷声 下课铃')
    word('年兽进教室了，我拿啥镇它？','拖鞋 鞭炮 作业')
    word('圣诞老人堵烟囱了，刚吃的啥？','饺子 火锅 奶茶')
    add('我给猪猪的蹄子涂了什么色？','color',palette.slice(0,n))
    add('哪张牌底下压着我的请假条？','card')
    add('我发誓再也不熬夜，举了几根指头？')
    add('圣诞老人收了我几双臭袜子？')
  } else if(level===1){
    word('企鹅离家出走，我拿啥味的冰哄它？','草莓 芒果 抹茶 牛奶 海盐')
    word('没抢到桃木剑，我拿啥做法？','饭勺 筷子 瓶盖 牙刷 锅铲')
    word('室友看我备注后绝交了，写的啥？','债主 饭搭子 冤种 闹钟 祖宗')
    word('我练铁头功，头上顶着啥？','碗 橘子 书 枕头 纸杯')
    word('教导主任路过，我在窗上画了啥？','猪 猫 兔子 爱心 烧饼')
    word('谁把我刚洗的袜子叼走了？','小狗 鹦鹉 企鹅 小猫 室友')
    add('圣诞树被我烫了个什么色的头？','color',palette.slice(0,n))
    add('老师飞来的粉笔头是什么色？','color',palette.slice(0,n))
    add('哪张牌背面写了我的小名？','card')
    add('帮我找找，哪张是免洗碗券？','card')
    add('我说再睡五分钟，说了几遍？')
    add('我准备往谭道友兜里塞几颗糖？')
  } else {
    const banks=[
      ['食堂阿姨的手一抖，鸡腿飞哪格了？','谭企鹅把我的压岁钱埋在哪格？','猪猪摘下墨镜，眼睛放哪格了？','哪块砖一踩，企鹅就唱歌？','哪张符能让我明早自然醒？','哪张是数学老师的免死金牌？','我给企鹅织的秋裤是啥色？','我把室友的头发染成了什么色？','几号驯鹿偷偷改行送外卖了？','刚才我妈路过，我切了几次屏？','哪号礼盒里装着上周的作业？','我今天第几次说要睡了？'],
      ['我打算从几月开始不拖延？','我骗我妈几点就睡了？','企鹅在哪桌点了鸳鸯锅？','哪号车厢飘出了烤肠味？','我的第几串烧烤被抢了？','我往雪人肚里塞了几个橘子？','我准备在几点敲响圣诞钟？','哪号麋鹿拿走了驾照？','哪张是我的火车票？','哪张背后有唇印？','哪张藏着谭道友的欠条？','哪张是去瑞士的机票？'],
      ['我在第几排把电影睡完了？','群主睡着后，群名被改了几次？','哪号柜一开，全是我的卷子？','企鹅把鱼埋在几号雪堆下？','我第几次拍照才睁开眼？','哪号雪人是我堆的？','我在几号窗口买的热狗？','哪杯全糖奶茶被我点成热水了？','哪张是谭道友的黑历史？','哪张藏着加鸡腿券？','哪张印着大仙的签名？','哪张是企鹅的工牌？'],
      ['我心里喊了多少遍“别点我”？','我把寒假作业封印在几号柜？','企鹅在几号摩天轮舱里晕车了？','哪支签上写着“建议重抽”？','哪一颗星星是我点亮的？','哪页课本上被我画满了腹肌？','我的圣诞暗号是多少？','我录大仙翻车，录到第几秒？','哪号座位坐着我的替身？','我穿几号球衣去给人递水？','哪颗雪球里是猪猪的假牙？','哪一扇窗后面藏着圣诞老人？']
    ]
    banks[level-2].forEach((line,i)=>{
      if(level===2&&i<4)add(line,'grid')
      else if(level===2&&[6,7].includes(i))add(line,'color',palette)
      else if(level===2&&i<6||level===3&&i>=8||level===4&&i>=8)add(line,'card')
      else add(line)
    })
  }
  return out
}
export const decks=realms.map((_,i)=>deck(i))
