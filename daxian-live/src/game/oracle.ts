import {allowance,decks,grade,twin,paints,pick,realms,viewers} from './oracleDeck'
import type {BroadcastSimulation} from './simulation'
import '../styles/oracle.css'

export interface Ledger { rounds:number; streak:number; used:number[][]; level:number; last:string; hits:number }
const cup='<img class="oracle-icon" alt="" src="./assets/oracle-cup.webp">'
const titles=['施法失误','成功施法','完美施法']
const comments=[
 [['公开翻车','签筒都没响，你倒是敢报。','道友，刚才那段我帮你剪了。','这卦算我的，我没扶稳桌子。'],
  ['歪打正着','合着刚才那一套都是表演？','偏成这样都能中？','明白了，罗盘是个摆件。']],
 [['法力尚浅','罗盘挺准的，再看看人。','要不把这卦寄存到明年？','我都站起来准备鼓掌了。'],
  ['灵验了','我就说这块招牌能挂。','别动，这段我要录给隔壁看。','来，刚才说退票的那位呢？']],
 [['天意难违','手法无可挑剔，结论另说。','这套动作可以收徒，答案先别教。','刚才那一下真漂亮。可惜了。'],
  ['神机妙算','服了，手稳，嘴也准。','道友，帮我看看明天放不放假。','这次我连挑刺的地方都没找到。']]
]
const btn=(id:string,label:string,style='')=>`<button data-do="${id}" class="${style}">${label}</button>`
type Phase='ask'|'spin'|'stop'|'risk'|'choose'|'reveal'|'result'|'levels'
export class Oracle {
  private root=document.createElement('section')
  private entry=document.createElement('div')
  private phase:Phase='ask'
  private q=decks[0][0]
  private guest=''
  private answer=0
  private selected:number[]=[]
  private grades:number[]=[]
  private opponent=''
  private rival=-1
  private repeat=0
  private rematch=false
  private eventAt=2+Math.floor(Math.random()*2)
  private eventOrder=pick(['企鹅','谭道友','回访'] as const)
  private count=1
  private rank=0
  private direction=1
  private angle=0
  private start=0
  private risk=0
  private raf=0
  private timer=0
  private result=''
  private note=''
  private rare=false
  private get log(){return this.sim.stats.oracle??={rounds:0,streak:0,used:realms.map(()=>[]),level:0,last:'',hits:0} as Ledger}
  private get level(){return this.log.level}
  private get spec(){return realms[this.level]}
  private get ready(){return this.log.rounds>=9&&!this.sim.stats.finaleChapter.journeyCompleted&&!this.sim.stats.finaleChapter.signedOff}
  constructor(private shell:HTMLElement,private sim:BroadcastSimulation,speaking:()=>boolean,private sound:(n:number)=>void,private react:(hit:boolean,rare:boolean)=>void){
    this.entry.className='oracle-entry'
    this.root.className='oracle'
    this.root.hidden=true
    this.root.setAttribute('aria-label','算命馆')
    shell.append(this.entry,this.root)
    for(const el of [this.root,this.entry]){
      el.onclick=e=>{
        const b=(e.target as HTMLElement).closest('button')
        if(!b||b.disabled)return
        if(b.dataset.do==='lock'&&e.detail>0)return
        this.act(b.dataset.do!)
      }
    }
    this.root.onpointerdown=e=>{
      if((e.target as HTMLElement).closest('[data-do=lock]')&&e.isPrimary&&e.button===0){
        e.preventDefault();this.lock(e.timeStamp)
      }
    }
    const resize=()=>{
      const chat=shell.querySelector('.chat-zone')!.getBoundingClientRect()
      const r=shell.getBoundingClientRect()
      const top=shell.querySelector('.top-hud')!.getBoundingClientRect().bottom-r.top+6
      const bottom=r.bottom-chat.top+4
      this.root.style.bottom=bottom+'px'
      this.root.style.height=Math.max(0,Math.min(r.height-top-bottom,Math.max(275,r.height*.46)))+'px'
      shell.dataset.oracleTop=String(r.height-bottom-parseFloat(this.root.style.height))
      this.entry.style.top=top+'px'
    }
    const observer=new ResizeObserver(resize)
    for(const el of [shell,shell.querySelector('.chat-zone')!,shell.querySelector('.top-hud')!])observer.observe(el)
    resize()
    this.eventAt+=this.log.rounds
    window.setInterval(()=>{
      if(!this.sim.casting||document.hidden||this.phase==='reveal'||this.phase==='stop')return
      const reactions=this.phase==='result'?['别收摊啊，下一位上麦了没','我刚进来，前面有回放吗','谁给我说说刚才发生了啥']:
        this.phase==='spin'?['不急不急，等它再转一圈','我替你盯着外面那根','谁动我手肘了！']:
        this.q.line.includes('企鹅')?['企鹅今晚出场费得加两条鱼','企鹅：有事请联系我经纪人']:
        /室友|寝|闹钟/.test(this.q.line)?['我室友也在看，她说你小心点','别说了，隔壁床已经坐起来了']:
        /作业|老师|教室/.test(this.q.line)?['别提作业，老师也在公屏里','在座的各位作业都写完了？']:
        ['我排了半天了，麦在哪儿领','路过，怎么还看进去了','等我拿个充电器','刚才有人拍到猪动了吗']
      this.murmur(this.dual?reactions:reactions.filter(x=>!x.includes('外面那根')),50)
    },4200)
    this.entry.hidden=true
    const welcome=()=>{
      if(speaking()){requestAnimationFrame(welcome);return}
      this.waiting=false
      this.home()
      this.entry.hidden=false
      if(!this.log.rounds&&!this.sim.journey.active)this.chat('谭道友','麦排好了，接九卦咱们就能出发。')
    }
    requestAnimationFrame(welcome)
  }
  private waiting=true
  home(){
    this.entry.innerHTML=btn('open',`${cup}算命馆 · ${this.log.rounds?'继续接麦':'接第一卦'}`,'gold')+(this.ready?btn('story','圣诞出发 ›'):'')
  }
  close(){
    cancelAnimationFrame(this.raf);clearTimeout(this.timer)
    if(this.phase==='reveal')this.finish()
    clearTimeout(this.chatter)
    this.root.hidden=true
    this.shell.classList.remove('casting')
    this.sim.casting=false
    this.entry.hidden=this.waiting
    this.home()
  }
  open(){
    if(this.waiting||this.sim.journey.active||this.sim.casting)return
    this.entry.hidden=true;this.root.hidden=false;this.sim.casting=true
    this.shell.classList.add('casting')
    this.shell.dataset.oracleTop=String(this.root.offsetTop)
    if(this.guest&&this.phase!=='result'&&this.phase!=='levels'){
      if(this.phase==='spin')this.spin()
      else if(this.phase==='stop')this.afterStop()
      else this.paint()
    }else if(this.log.rounds>=18){this.phase='levels';this.paint()}
    else this.next()
  }
  private chat(name:string,line:string){this.sim.pushExternalChat(name,line,name==='谭道友')}
  private chatter=0
  private lastComment=''
  private murmur(pool:string[],delay=550){
    clearTimeout(this.chatter)
    const lines=pool.filter(x=>x!==this.lastComment)
    const phase=this.phase
    this.chatter=window.setTimeout(()=>{
      if(!this.sim.casting||phase!==this.phase)return
      this.lastComment=pick(lines.length?lines:pool)
      this.chat(pick(viewers.filter(v=>v!==this.guest)),this.lastComment)
    },delay)
  }
  private next(){
    const log=this.log
    if(log.rounds<18)log.level=Math.floor(log.rounds/3)
    const deck=decks[this.level], used=log.used[this.level]
    if(used.length>=deck.length)used.splice(0,used.length-1)
    const index=pick(deck.map((_,i)=>i).filter(i=>!used.includes(i)))
    used.push(index);this.q=deck[index]
    this.answer=Math.floor(Math.random()*this.spec[1])
    this.selected=[];this.grades=[];this.risk=0;this.count=1;this.rare=false
    this.direction=this.level>=2?pick([1,-1]):1
    this.opponent='';this.note=''
    if(this.rematch){
      this.repeat++;this.rematch=false
      this.note=this.repeat===1?'刚才不算，再来一卦！':'最后一次，我这回真服。'
    }else{
      this.repeat=0
      this.guest=pick(viewers.filter(v=>v!==this.guest))
      if(log.rounds+1>=this.eventAt){
        this.eventAt=log.rounds+1+pick([3,4])
        if(this.eventOrder==='回访')this.rematch=true
        else {
          this.opponent=this.eventOrder
          this.rival=Math.floor(Math.random()*this.spec[1])
          this.note=this.opponent==='企鹅'?'谭企鹅也啄了一张，先藏着。':'谭道友来踢馆，已封好答案。'
        }
        this.eventOrder=({'企鹅':'谭道友','谭道友':'回访','回访':'企鹅'} as const)[this.eventOrder]
      }
    }
    this.phase='ask';this.paint();this.sound(3)
    this.chat(this.guest,this.note&&this.repeat?this.note:this.q.line)
    this.murmur(this.repeat?['还赖在麦上呢哈哈哈','同一个人怎么排了两次队']:this.level>=2?['我刚来，这是在考驾照吗','这俩针我一只眼睛盯一个','这要能中我今天就写作业']:['这也能算？那我先排个队','前面的别挤，我端着碗呢','我先把音量调小，怕她又叫','这位的精神状态很适合本直播间'],700)
    if(this.opponent)this.chat('谭道友',this.opponent==='企鹅'?'我家企鹅说它也会，给它个机会。':'这卦我也来。谁输谁洗碗。')
  }
  private act(id:string){
    if(id==='open')return this.open()
    if(id==='leave')return this.close()
    if(id==='story'&&this.ready){this.close();this.sim.startV4Adventure();return}
    if(id==='levels'&&this.log.rounds>=18){this.phase='levels';this.paint();return}
    if(id.startsWith('l')&&this.phase==='levels'){this.log.level=+id.slice(1);this.next();return}
    if(id==='next'&&this.phase==='result'){this.next();return}
    if(id==='start'&&this.phase==='ask')return this.spin()
    if(id==='lock')return this.lock(performance.now())
    if(id==='double'&&this.phase==='risk'){this.risk++;this.spin();return}
    if(id==='keep'&&this.phase==='risk'){this.phase='choose';this.paint();return}
    if(id==='skip'&&this.phase==='reveal')return this.finish()
    if(this.phase!=='choose')return
    if(id==='show'&&this.selected.length===this.count)return this.reveal()
    if(!id.startsWith('a'))return
    const i=+id.slice(1)
    if(this.selected.includes(i))this.selected=this.selected.filter(v=>v!==i)
    else if(this.count===1)this.selected=[i]
    else if(this.selected.length<this.count)this.selected.push(i)
    else return
    this.sound(4);this.paint()
  }
  private get dual(){return this.level>=2}
  private target=0
  private lead=150
  private get dir(){return this.direction*(this.level>=4&&this.grades.length%2?-1:1)*(this.risk%2?-1:1)}
  private at(t:number){return this.dir*((t-this.start)*this.spec[2]*(this.risk?1.35:1)/1000-this.lead)}
  private spin(){
    this.lead=pick([150,180,210,245])
    this.target=pick([100,140,210,255])
    this.phase='spin';this.paint()
    this.murmur(this.dual?['我眼睛已经分头行动了','内圈跑反了哈哈哈','谁帮我按住里面那根','两根一起！我先闭眼了']:['有人和我一起屏住呼吸吗','刚刚谁说卡了的，别吓我','这回眼镜戴正了','等一下，我手机也跟着转了'],430)
    this.start=performance.now()
    const needle=this.root.querySelector<HTMLElement>('.needle')!
    const inner=this.root.querySelector<HTMLElement>('.second-needle')
    const tick=()=>{
      const a=this.at(performance.now())
      needle.style.transform='rotate('+a+'deg)'
      if(inner)inner.style.transform='rotate('+(this.target+twin(this.level,a,this.spec[3]).offset)+'deg)'
      this.raf=requestAnimationFrame(tick)
    }
    tick()
  }
  private lock(time:number){
    if(this.phase!=='spin')return
    cancelAnimationFrame(this.raf)
    this.angle=this.at(time>=this.start&&time<=performance.now()+5?time:performance.now())
    const outer=grade(this.angle,this.spec[3])
    const g=this.dual?twin(this.level,this.angle,this.spec[3]).grade:outer
    if(this.risk)this.count=g?this.count*2:1
    else this.grades.push(g)
    this.sound(g)
    this.note=this.risk?(g?'翻倍成功！':'逆转失败，只留一签'):titles[g]
    this.phase='stop';this.paint()
    this.root.dataset.grade=String(g)
    this.chat(pick(viewers),pick([
      ['这一下给我按清醒了','没关系，剩下的交给玄学','这手速是赶着下播吗'],
      ['停住了！','还真给她卡进去了','行，手挺稳'],
      ['正中间！！！','这一下值得回放','这一手我学了三天']
    ][g]))
    this.timer=window.setTimeout(()=>this.afterStop(),520)
  }
  private afterStop(){
    if(!this.risk&&this.grades.length<this.spec[4])return this.spin()
    if(!this.risk)({rank:this.rank,count:this.count}=allowance(this.level,this.grades))
    const offer=this.rank===2&&this.count>1&&this.count*2<this.spec[1]&&this.risk<2&&(this.risk===1||Math.random()<.55)
    this.phase=offer?'risk':'choose';this.paint()
    this.murmur(offer?['别贪啊大仙','我已经捂住眼睛了']:['我跟大仙选的一样，虽然我还没选','我把答案写手心里了','我赌她又要改主意','别问我，我上次全错了'],720)
    if(offer)this.chat('谭道友',this.risk?'你还真敢啊？':'道友，见好就收啊。')
  }
  private reveal(){
    this.phase='reveal';this.paint();this.sound(5)
    this.murmur(['开开开！','麦上那位别笑啊','别眨眼！','录屏已经开了','我手机都拿倒了'],230)
    const cells=this.root.querySelectorAll<HTMLElement>('[data-cell]')
    const label=this.root.querySelector<HTMLElement>('.oracle-hint')!
    const kind=this.q.kind
    const sequence=this.q.choices.map((_,i)=>i).filter(i=>i!==this.answer)
    if(kind==='card')sequence.sort((a,b)=>Number(this.selected.includes(a))-Number(this.selected.includes(b)))
    const total=kind==='grid'||kind==='card'?sequence.length:15
    const begin=performance.now()
    let prev=-1
    const tick=()=>{
      const t=Math.min(1,(performance.now()-begin)/1350)
      const k=Math.floor(total*(1-(1-t)**2))
      if(k!==prev){
        if(kind==='grid'||kind==='card'){
          for(let j=prev+1;j<=k&&j<total;j++)cells[sequence[j]].classList.add('spent')
        }else{
          const i=(this.answer+(total-k)*(cells.length===50?13:1))%cells.length
          cells.forEach((cell,j)=>cell.classList.toggle('lit',j===i))
          if(kind==='color'){label.style.background=paints[i];label.textContent= this.q.choices[i];label.style.color='#170903'}
          else label.textContent=(kind==='word'?'签文　':'✦　')+this.q.choices[i]
        }
        prev=k
      }
      if(t<1)this.raf=requestAnimationFrame(tick)
      else {
        cells[this.answer].classList.add('lit')
        this.timer=window.setTimeout(()=>this.finish(),this.count/this.spec[1]<=.1?400:180)
      }
    }
    tick()
  }
  private finish(){
    if(this.phase!=='reveal')return
    clearTimeout(this.timer)
    cancelAnimationFrame(this.raf)
    this.phase='result'
    const log=this.log,hit=this.selected.includes(this.answer),prob=this.count/this.spec[1]
    log.rounds++;log.hits+=Number(hit)
    log.streak=hit?Math.max(0,log.streak)+1:Math.min(0,log.streak)-1
    this.sim.stats.callersHandled++
    this.sim.evaluatePhaseProgression()
    this.rare=hit&&prob<=.1
    const [title,...lines]=comments[this.rank][Number(hit)]
    const streak=Math.abs(log.streak)
    const tag=streak>=2?streak+(hit?' 连中':' 连空')+'　':''
    let reply=pick(lines.filter(x=>x!==log.last))
    if(this.opponent){
      const won=this.rival===this.answer
      reply=this.opponent==='企鹅'?(won?(hit?'要不你俩合开个馆？':'我养这么久都不知道它有这本事。'):hit?'企鹅默默把签藏起来了。':'好了，你俩谁也别笑谁。'):
        won?(hit?'不愧是我教出来的。':'来人，把直播间名字改一下。'):hit?'刚才网络有点问题。':this.selected.includes(this.rival)?'咱俩一起转行吧。':'此人八字有问题，下一位。'
      if(won&&!hit&&this.opponent==='企鹅')this.chat('全糖去冰','主播让一让，挡着大师了。')
    }
    if(this.repeat===1&&Math.random()<.5)this.rematch=true
    if(this.repeat)this.chat(this.guest,hit?(log.streak>=3?'您什么时候收徒？':'刚才我说话声音有点大。'):'我现在有点相信科学了。')
    if(this.rare){
      this.chat('隔壁张天师','？？？这也能中！');this.chat('全糖去冰','有人录屏了吗！')
      this.sim.recordExternalMoment(`${this.spec[0]}境，${this.spec[1]} 选 ${this.count}，命中「${this.q.choices[this.answer]}」`)
    }else if(streak>=3)this.chat('只吃薯条',hit?'再中我要拜师了。':'别急，我去扶一下招牌。')
    else this.chat(this.guest,hit?pick(['你咋知道的？','真给你算中了！','你是不是在我家？']):pick(['差了一整个银河系。','要不你再瞅瞅？','没事，我替你保密。']))
    if(this.rematch)this.chat(this.guest,hit?'等会儿，刚才肯定蒙的。再来！':'别挂别挂，我再给你一次机会。')
    if(this.rare&&prob<=.04)this.chat('半夜偷菜','我刚进来，这里真有神仙啊？')
    this.chat('谭道友',reply);log.last=reply
    this.note=reply
    const odds=(prob*100).toFixed(1).replace(/\.0$/,'')+'%'
    const gain=this.sim.settleOracle(hit,this.rank,prob,log.streak,this.level,pick(viewers.filter(v=>v!==this.guest)))
    this.murmur(this.rare?['把刚才那段置顶！！','谁把隔壁直播间的人都叫来了']:hit?['下一位！我要看连中','主播先别走，顺便算算我','刚才谁说不灵的？']:['这段能剪进宣传片吗','我笑得把耳机线扯掉了','没事，下一位也没看见'],850)
    const answer=this.q.choices[this.answer]
    const choices=this.selected.map(i=>i===this.answer?'<b>'+answer+'</b>':this.q.choices[i]).join('、')
    const milestone=log.rounds===6?'下一境 · 双盘同时锁定':log.rounds===9?'九卦已满 · 可出发':log.rounds===18?'六境已开':log.rounds<18&&log.rounds%3===0?'下一境 · '+realms[log.rounds/3][0]:''
    this.result=`<div class="outcome ${hit?'hit':'miss'}">
      <div class="win-title">${hit?'猜中了！':'没猜中'}<small>${this.rare?'天降奇迹':title}</small></div>
      <div class="truth"><span>正确答案</span><strong>${answer}</strong></div>
      <div class="your-pick">你选了 ${choices}${this.opponent?'　'+this.opponent+'选了 '+this.q.choices[this.rival]:''}</div>
      <div class="receipts">${titles[this.rank]} · 命中率 ${odds}　<span>观众 ${gain>=0?'+':''}${gain}</span></div>
      ${tag||milestone?'<em>'+tag+milestone+'</em>':''}</div>`
    this.sound(this.rare?6:hit?2:0);this.react(hit,this.rare)
    this.paint();this.sim.saveSnapshot()
  }
  private wheel(){
    const w=this.spec[3], a=this.phase==='spin'?-this.lead*this.dir:this.angle
    const inner=twin(this.level,a,w)
    const band=(width:number)=>`--w:${width}deg;--p:${width*.4}deg`
    return `<div class="dial ${this.dual?'dual':''}" style="${band(w)}">
      <i class="ring current" style="inset:0"></i>
      <div class="needle" style="inset:0;transform:rotate(${a}deg)"></div>
      ${this.dual?`<i class="ring current second-band" style="${band(inner.innerWidth)};transform:rotate(${this.target}deg)"></i>
      <div class="needle second-needle" style="transform:rotate(${this.target+inner.offset}deg)"></div>`:''}
      <span class="pivot"></span></div>`
  }
  private paint(){
    const p=this.phase, log=this.log, n=this.spec[1],q=this.q
    let body='',hint='',buttons=''
    if(p==='levels'){
      body='<div class="tiles">'+realms.map(([name,num],i)=>btn('l'+i,name+' · '+num+'签')).join('')+'</div>'
      hint='六境已开 · 选一境重新上麦'
    }else if(p==='spin'||p==='stop'){
      body=this.wheel()
      hint=p==='stop'?this.note:(this.risk?'逆天改命':(this.grades.length+1)+' / '+this.spec[4])+(this.dual?'　外针进金区、内针进蓝区，同时锁定':'　指针到金色区时锁定，正中最佳')
      buttons=btn('lock',p==='spin'?'锁 定':this.note,'gold')
    }else if(p==='risk'){
      body=`<div class="verdict"><small>完美施法</small><strong>逆天改命？</strong><b>再锁一次高速罗盘</b><span>成功选 ${this.count*2} 个 · 失误只剩 1 个</span></div>`
      hint=this.risk?'谭道友　你还真敢啊？':'谭道友　见好就收啊。'
      buttons=btn('keep','收手 · 选 '+this.count+' 个')+btn('double','逆天改命','gold')
    }else if(p==='result'){
      body=this.result
      hint='谭道友　'+this.note
      buttons=(this.ready?btn('story','圣诞出发'):'')+(log.rounds>=18?btn('levels','换境界'):'')+btn('next',this.rematch?'再算一次':'下一卦','gold')
    }else{
      const cols=q.kind==='grid'?3:n===50?10:n===20?5:n===12||n===8?4:n===3?3:5
      const cells=q.choices.map((choice,i)=>`<button data-do="a${i}" data-cell aria-pressed="${this.selected.includes(i)}" ${p==='choose'?'':'disabled'}>${q.kind==='color'?'<i style="background:'+paints[i]+'"></i>':''}${choice}</button>`)
      if(q.kind==='grid')cells.splice(4,0,'<span>'+cup+'</span>')
      body=`<div class="tiles ${q.kind} n${n}" style="--cols:${cols}">${cells.join('')}</div>`
      if(p==='ask'){
        hint=this.note||(this.dual?'双重罗盘 · 两根针要同时进入各自的亮区':'先转罗盘，停得越准，能选的答案越多')
        buttons=btn('start','开始施法','gold')
      }else if(p==='choose'){
        hint=titles[this.rank]+'　选 '+this.count+' 个 · 已选 '+this.selected.length+' 个'
        buttons=btn('show',this.selected.length===this.count?'确认预言':'还差 '+(this.count-this.selected.length)+' 个','gold')
      }else{
        hint='天机将现…';buttons=btn('skip','跳过揭晓')
      }
    }
    const penguin=(this.opponent==='企鹅'&&['ask','result'].includes(p))||(this.rare&&p==='result')
    this.root.dataset.phase=p
    this.root.classList.toggle('rare',this.rare&&p==='result')
    this.root.dataset.grade=String(this.grades.at(-1)??-1)
    this.root.innerHTML=`<div class="oracle-top"><b>${cup}${this.spec[0]} · ${log.rounds>=18?'自在':(log.rounds-Number(p==='result')+3)%3+1+'/3'}</b>
      <span>${p==='levels'?'算命馆':this.guest+'　连麦中'}</span>${btn('leave','收摊 ×')}</div>
      <div class="question">${p==='levels'?'本场 '+log.rounds+' 卦 · 命中 '+log.hits+' 卦':q.line}</div>
      <div class="oracle-body">${body}</div>
      <div class="oracle-hint" aria-live="polite">${hint}</div>
      <div class="oracle-foot">${buttons}</div>
      ${penguin?`<div class="pet"><img src="./assets/v54/penguin_point/06.webp" alt="谭企鹅">${p==='result'&&this.opponent==='企鹅'&&this.rival===this.answer?'<b>大仙</b>':''}</div>`:''}`
    if(p==='result'&&this.rare){
      const burst=document.createElement('div')
      burst.className='burst'
      burst.innerHTML=Array.from({length:this.count===1?32:18},(_,i)=>`<i style="--angle:${i*137}deg;--delay:${i%5*45}ms">✦</i>`).join('')
      this.root.append(burst)
    }
    const show=this.root.querySelector<HTMLButtonElement>('[data-do=show]')
    if(show)show.disabled=this.selected.length!==this.count
  }
}
