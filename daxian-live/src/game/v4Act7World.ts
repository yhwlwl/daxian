import { AlpineView, AlpineAudio } from './alpineView';
import { V4Act5ParticlesOverlay } from './v4Act5Particles';
import { V4Act6BloomOverlay } from './v4Act6Bloom';
import { BroadcastChronicle, BroadcastStats, TanState, V4PermanentWorldArchive } from '../types';

export const WORLD_ARCHIVE_STORAGE_KEY = new URLSearchParams(location.search).get('debug')==='1'?'daxian_test_archive':'daxian_v4_world_archive_v1';

export type PosterThemeId = 'crimson_gold' | 'aurora_snow' | 'spring_bloom';

export interface V4Act7Callbacks extends AlpineAudio {
  onSound?: (
    sfx:
      | 'shaker'
      | 'glint'
      | 'magic'
      | 'christmas'
      | 'stamp'
      | 'mic'
      | 'boing'
      | 'pig_win'
      | 'pig_miss'
      | 'coin'
      | 'wood'
      | 'rocket',
  ) => void;
  onArchiveUpdated: (archive: V4PermanentWorldArchive) => void;
  onRestartStory: () => void;
  onReturnToLive: () => void;
}

export function loadWorldArchive(): V4PermanentWorldArchive | null {
  try {
    const raw = localStorage.getItem(WORLD_ARCHIVE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as V4PermanentWorldArchive;
  } catch {
    return null;
  }
}

export function saveWorldArchive(archive: V4PermanentWorldArchive): boolean {
  try {
    localStorage.setItem(WORLD_ARCHIVE_STORAGE_KEY, JSON.stringify(archive));
  } catch {
    // Preserve the original talisman, story and replay when a large photograph exceeds quota.
    try {
      const small = structuredClone(archive);
      delete small.chronicle.treePhotoUrl;
      delete small.chronicle.bloomPhotoUrl;
      localStorage.setItem(WORLD_ARCHIVE_STORAGE_KEY, JSON.stringify(small));
    } catch {
      return false;
    }
  }
  return true;
}

export class V4Act7WorldOverlay {
  private root = document.createElement('div');
  private sub = document.createElement('div');
  private archive: V4PermanentWorldArchive;
  private app?: { destroy: () => void };
  private view: AlpineView;
  private raf=0;
  private playing=false;
  private timers: number[] = [];
  constructor(
    container: HTMLElement,
    stats: BroadcastStats,
    tan: TanState,
    chronicle: BroadcastChronicle,
    private cb: V4Act7Callbacks,
    forceHub = false,
  ) {
    const existing = loadWorldArchive();
    this.archive =
      forceHub && existing
        ? existing
        : {
            version: 1,
            signedOffOnce: existing?.signedOffOnce ?? false, codaSegment:existing?.codaSegment,
            completedAt: existing?.completedAt || new Date().toISOString(),
            stats: structuredClone(stats),
            tan: structuredClone(tan),
            chronicle: structuredClone(chronicle),
          };
    this.root.className = 'v4-overlay alpineView sanctuary';
    this.root.onpointerdown = (e) => e.stopPropagation();
    container.appendChild(this.root);
    this.root.innerHTML = `
    <div class="vistaTools">
     <button id="vistaHide">隐藏界面</button><button id="vistaMute"></button>
     <div class="vistaLine" hidden></div>
     <nav>
      <button id="vistaMenu" aria-expanded="false">留念</button>
      <button id="a7FormalSignOffBtn">正式下播</button>
      <button id="a7ReturnLiveBtn" hidden>回直播间</button>
     </nav>
     <div class="vistaOptions" hidden>
      <button id="a7ReadLetterBtn">重读圣诞来信</button>
      <button id="a7ReplayMiracleBtn">重温粒子奇迹</button>
      <button id="reBloom">重看花开</button>
      <button id="a7SavePosterBtn">保存纪念图</button>
      <button id="purePhoto">保存纯风景</button>
      <button id="reCoda">重温尾声</button><button id="a7RestartBtn">重新开播</button>
     </div>
    </div>
    <div class="vistaPreview" hidden></div>
    <dialog class="vistaRestart" aria-labelledby="restartTitle">
      <form method="dialog">
        <h2 id="restartTitle">再开一场直播？</h2>
        <p>本局进度会重置，留念和圣诞来信都会保留。</p>
        <div><button value="cancel" autofocus>留在花谷</button><button value="restart">重新开播</button></div>
      </form>
    </dialog>`;
    this.sub.className = 'vistaSub';
    this.sub.hidden = true;
    this.root.appendChild(this.sub);
    this.view = new AlpineView(this.root, cb, 'world');
    const get = (id: string) => this.root.querySelector<HTMLButtonElement>('#' + id)!;
    const tools = this.root.querySelector<HTMLElement>('.vistaTools')!;
    const menu = this.root.querySelector<HTMLElement>('.vistaOptions')!;
    const toggle = (open = false) => {
      menu.hidden = !open;
      get('vistaMenu').ariaExpanded = String(open);
    };
    const sign = get('a7FormalSignOffBtn');
    sign.hidden = this.archive.signedOffOnce;
    const returnLive = get('a7ReturnLiveBtn');
    returnLive.hidden = !this.archive.signedOffOnce;
    returnLive.onclick = () => this.cb.onReturnToLive();
    if (sign.hidden) get('vistaMenu').textContent = '留念 · 重温';
    const mute = get('vistaMute');
    mute.textContent = cb.isMuted?.() ? '开启声音' : '静音';
    mute.onclick = () => {
      mute.textContent = cb.onToggleMute?.() ? '开启声音' : '静音';
    };
    get('vistaMenu').onclick = () => toggle(menu.hidden);
    get('vistaHide').onclick = () => {
      toggle();
      tools.hidden = true;
    };
    this.view.canvas.tabIndex=0;this.view.canvas.onkeydown=e=>{if(e.key==='Enter')this.view.canvas.click()};
    this.view.canvas.onclick = () => {
      if(this.playing)return;
      tools.hidden = false;
      toggle();
    };
    get('a7ReadLetterBtn').onclick = () => this.launch('letter');
    get('a7ReplayMiracleBtn').onclick = () => this.launch('stars');
    get('reBloom').onclick = () => this.launch('flower');
    get('a7SavePosterBtn').onclick = () => this.preview(true);
    get('purePhoto').onclick = () => this.preview(false);
    const restart = this.root.querySelector<HTMLDialogElement>('.vistaRestart')!;
    get('a7RestartBtn').onclick = () => {
      restart.returnValue = '';
      restart.showModal();
    };
    restart.onclose = () => {
      if (restart.returnValue === 'restart') this.cb.onRestartStory();
      else get('vistaMenu').focus();
    };
    menu.addEventListener('click', () => toggle());
    const line = this.root.querySelector<HTMLElement>('.vistaLine')!;
    const say = (s: string) => {
      line.hidden = !s;
      line.textContent = s;
    };
    if (!sign.hidden) {
      this.persist();
      say('观众：大仙，明天还播吗？');
      sign.disabled = true;
      this.timers.push(
        window.setTimeout(() => {
          say('大仙：这个得先让我给自己算一卦。');
          sign.disabled = false;
        }, 2800),
        window.setTimeout(() => say(''), 7600),
      );
    }
    const coast=new Image();
    coast.src='./assets/journey_la.jpg';
    coast.alt='';
    coast.className='codaCoast';
    const replay=get('reCoda');
    replay.hidden=!sign.hidden;
    const play=(segment=0,record=false)=>{
      if(this.playing)return;
      this.playing=true;
      this.timers.forEach(id=>clearTimeout(id));
      toggle();say('');sign.hidden=true;
      this.root.classList.add('inCoda');
      tools.hidden=false;
      const card=document.createElement('div');
      card.className='afterword';
      card.setAttribute('aria-live','polite');
      const backdrop=document.createElement('div');
      backdrop.className='codaSky';
      backdrop.append(coast);
      const end=document.createElement('div');
      end.className='codaSeal';
      end.textContent='完';
      this.root.append(backdrop,card,end);
      coast.onerror=()=>coast.hidden=true;
      coast.hidden=coast.complete&&!coast.naturalWidth;
      const passages=[
        ['至于那些还没看过的风景，','就留给时间，留给远方，','留给某个恰好的晴天。'],
        ['剧本写到这里，不是因为没有后来。','只是有些后来，还没到落笔的时候。'],
        ['故事总要有个结尾。','但风景不必。']
      ];
      const starts=[0,10,22];
      let time=starts[segment]??0,last=0,current=-1;
      const smooth=(a:number,b:number,t:number)=>{
        const k=Math.max(0,Math.min(1,(t-a)/(b-a)));
        return k*k*(3-2*k);
      };
      const step=(now:number)=>{
        if(!document.hidden&&this.view.loaded){
          if(last)time+=Math.min(.125,(now-last)/1000);
          last=now;
          const i=time<10?0:time<22?1:2;
          if(i!==current){
            if(current<0)this.cb.score?.('coda');
            current=i;
            if(record){this.archive.codaSegment=i;this.persist()}
            card.replaceChildren(...passages[i].map(line=>{const p=document.createElement('span');p.textContent=line;return p}));
          }
          this.view.setCoda(time);
          // One daylight memory, the pier at sundown, then the last line in darkness.
          const night=smooth(18.6,24.8,time);
          backdrop.style.opacity=String(smooth(8,11.7,time)*(1-smooth(34,36.8,time)));
          coast.style.opacity=String(1-night);
          card.dataset.beat=String(i);
          card.style.setProperty('--shade',String(1-night));
          end.style.opacity=String(smooth(30.5,31.8,time)*(1-smooth(33.1,34.4,time)));
          get('vistaMute').style.visibility=time>=23?'hidden':'';
          get('vistaMute').style.opacity=String(1-smooth(19,23,time));
          const local=time-starts[i];
          Array.from(card.children).forEach((p,j)=>{
            const delay=j*(i===2?3.3:1.55);
            (p as HTMLElement).style.opacity=String(Math.max(0,Math.min(1,(local-delay)/1.15,([9.7,9.3,8.3][i]-local)/1.3)));
          });
          if(time>=37){
            if(record){
              this.archive.signedOffOnce=true;delete this.archive.codaSegment;
              this.archive.completedAt=new Date().toISOString();this.persist();
            }
            this.cb.score?.('breeze');this.view.setCoda(0);
            this.root.classList.remove('inCoda');card.remove();backdrop.remove();end.remove();get('vistaMute').style.visibility='';get('vistaMute').style.opacity='';tools.hidden=true;
            get('vistaMenu').textContent='留念 · 重温';replay.hidden=false;returnLive.hidden=false;tools.hidden=false;this.playing=false;return;
          }
        }else last=0;
        this.raf=requestAnimationFrame(step);
      };
      this.raf=requestAnimationFrame(step);
    };
    sign.onclick=()=>play(Number(container.dataset.preview?.match(/^end([012])$/)?.[1]??0),true);
    replay.onclick=()=>play();
    if(this.archive.codaSegment!==undefined&&!this.archive.signedOffOnce)play(this.archive.codaSegment,true);
    else if(sign.hidden)tools.hidden=false;
  }
  private persist() {
    const ok = saveWorldArchive(this.archive);
    this.cb.onArchiveUpdated(this.archive);
    return ok;
  }
  private launch(which: 'stars' | 'letter' | 'flower') {
    this.sub.hidden = false;
    this.view.pause(true);
    const close = () => {
      this.app?.destroy();
      this.app = undefined;
      this.sub.hidden = true;
      this.view.pause(false);
      this.cb.score?.('meadow');
      this.root.querySelector('#vistaMute')!.textContent = this.cb.isMuted?.() ? '开启声音' : '静音';
    };
    const read = () => {
      this.app?.destroy();
      this.app = new V4Act6BloomOverlay(
        this.sub,
        { ...this.cb, onComplete: close },
        {
          letterOnly: which === 'letter',
          stage: which === 'flower' ? 'dawn' : undefined,
          onExitRevisit: close,
        },
      );
    };
    if (which === 'stars') {
      this.app = new V4Act5ParticlesOverlay(
        this.sub,
        this.archive.stats,
        this.archive.chronicle,
        {
          ...this.cb,
          onTreePhotoSaved: (url) => {
            this.archive.chronicle.treePhotoUrl = url;
            this.persist();
          },
          onComplete: read,
        },
        { initialStage: 'galaxy', onExitLab: close },
      );
    } else read();
  }
  private preview(people: boolean) {
    const url = this.view.photo(people);
    if (!url) return;
    const sheet = this.root.querySelector<HTMLElement>('.vistaPreview')!;
    sheet.hidden = false;
    sheet.innerHTML = `<img alt="阿尔卑斯山的春天"><div><a download="阿尔卑斯山的春天-2026${people ? '-合影' : '-纯风景'}.jpg">下载原图</a><button>返回花谷</button></div>`;
    sheet.querySelector('img')!.src = url;
    sheet.querySelector('a')!.href = url;
    sheet.querySelector('button')!.onclick = () => {
      sheet.hidden = true;
      sheet.replaceChildren();
    };
    this.cb.onSound?.('stamp');
  }
  destroy() {
    this.timers.forEach((id) => clearTimeout(id));
    cancelAnimationFrame(this.raf);this.app?.destroy();
    this.view.destroy();
    this.root.remove();
    this.cb.score?.('quiet');
  }
}
