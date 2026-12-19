export const realms = [
  ['炼气',3,90,60,1],['筑基',5,120,48,1],['金丹',8,150,40,1],
  ['元婴',12,180,36,2],['化神',20,210,30,2],['渡劫',50,240,24,3]
] as const
export function grade(angle:number,width:number) {
  const distance = Math.abs(((angle%360+540)%360)-180)
  return distance<=width*.2+1e-9 ? 2 : distance<=width/2+1e-9 ? 1 : 0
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
    word('我刚在被窝里偷偷出了什么？','石头 剪刀 布')
    word('我把最后一根薯条藏哪儿了？','袖子 兜里 嘴里')
    word('哪只猪偷戴了我的墨镜？','小红猪 柠檬猪 我自己')
    word('今晚我给室友安排了什么梦？','暴富 飞升 补考')
    word('我给雪人安了个什么鼻子？','辣条 萝卜 烤肠')
    word('我刚把闹钟改成了什么声音？','鸡叫 雷声 下课铃')
    word('我准备拿什么去收服年兽？','拖鞋 鞭炮 作业')
    word('我给圣诞老人留了什么夜宵？','饺子 火锅 奶茶')
    add('我偷偷涂了哪种颜色的指甲？','color',palette.slice(0,n))
    add('哪张牌底下压着我的请假条？','card')
    add('我对着镜头比了几根手指？')
    add('我藏了几只备用圣诞袜？')
  } else if(level===1){
    word('我给企鹅点了什么口味的冰？','草莓 芒果 抹茶 牛奶 海盐')
    word('我拿什么当了今晚的法器？','饭勺 筷子 瓶盖 牙刷 锅铲')
    word('我给室友的备注是哪一个？','债主 饭搭子 冤种 闹钟 祖宗')
    word('猜我现在头上顶着啥？','碗 橘子 书 枕头 纸杯')
    word('我刚在窗户上画了什么？','猪 猫 兔子 爱心 烧饼')
    word('我的袜子被谁叼走了？','小狗 鹦鹉 企鹅 小猫 室友')
    add('我给圣诞树挂了什么色的灯？','color',palette.slice(0,n))
    add('我偷拿了哪根颜色的粉笔？','color',palette.slice(0,n))
    add('哪张牌背面写了我的小名？','card')
    add('帮我找找，哪张是免洗碗券？','card')
    add('我今天偷偷按掉了几次闹钟？')
    add('我准备往谭道友兜里塞几颗糖？')
  } else {
    const banks=[
      ['鸡腿藏在哪一格？','我的私房钱塞在哪格？','哪格里藏着小猪的墨镜？','企鹅踩中了哪块地砖？','哪张符能让我明早自然醒？','我把哪张牌折了个角？','我的围巾是什么颜色？','我把室友的头发染成了什么色？','我给哪号驯鹿放了假？','我给你偷偷点了几次赞？','我把哪号礼盒寄去了伦敦？','我今天第几次说要睡了？'],
      ['我给哪月的自己写了封信？','我把手表拨到了几点？','我订了几号包厢吃火锅？','哪号车厢飘出了烤肠味？','我的第几串烧烤被抢了？','我往雪人肚里塞了几个橘子？','我准备在几点敲响圣诞钟？','哪号麋鹿拿走了驾照？','哪张是我的火车票？','哪张背后有唇印？','哪张藏着谭道友的欠条？','哪张是去瑞士的机票？'],
      ['我坐在电影院的第几排？','我偷偷改了几次群名？','我的幸运储物柜是几号？','企鹅把鱼埋在几号雪堆下？','我第几次拍照才睁开眼？','哪号雪人是我堆的？','我在几号窗口买的热狗？','我的奶茶取餐号是多少？','我给哪张牌画了胡子？','哪张藏着加鸡腿券？','哪张印着大仙的签名？','哪张是企鹅的工牌？'],
      ['我心里默念的是哪个数？','我把礼物锁进了几号柜？','摩天轮上我坐的几号舱？','猜我抽到了多少号签？','哪一颗星星是我点亮的？','我撕掉了这本书的第几页？','我的圣诞暗号是多少？','我在第几秒按下了暂停？','哪号座位坐着我的替身？','我的球衣背号是多少？','我把哪号雪球带回家了？','哪一扇窗后面藏着圣诞老人？']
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
