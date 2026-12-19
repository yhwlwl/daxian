export type DebugChapterId =
  | 'act1_teleport'
  | 'act2_la'
  | 'act3_market'
  | 'act3_train'
  | 'pig_window'
  | 'act3_train_arrival'
  | 'act4_snowball'
  | 'act4_cabin'
  | 'act5_galaxy'
  | 'act5_constellation'
  | 'act5_tree'
  | 'act6_bloom'
  | 'act7_world' | 'cabin_fire' | 'cabin_explore' | 'talisman_anomaly' | 'draw_spell' | 'stabilize_talisman' | 'rescue_penguin' | 'guide_starlight' | 'balcony_door' | 'balcony_talisman' | 'talisman_dissolve' | 'end0' | 'end1' | 'end2';

interface DebugChapter {
  id: DebugChapterId;
  label: string;
  note: string;
}

const CHAPTERS: DebugChapter[] = [
  { id: 'act1_teleport', label: '传送', note: '第一幕' },
  { id: 'act2_la', label: '洛杉矶', note: '第二幕' },
  { id: 'act3_market', label: '瑞士市集', note: '第三幕' },
  { id: 'act3_train', label: '雪国列车', note: '第三幕' },
  { id: 'pig_window', label:'小猪重逢',note:'伦敦车票' },
  { id: 'act3_train_arrival', label: '列车到站', note: '转场预览' },
  { id: 'act4_snowball', label: '雪仗', note: '第四幕' },
  { id: 'act4_cabin', label: '木屋', note: '第四幕' },
  { id: 'act5_galaxy', label: '银河', note: '第五幕' },
  { id: 'act5_constellation', label: '三小只合影', note: '第五幕' },
  { id: 'act5_tree', label: '极光圣诞树', note: '第五幕' },
  {id:'cabin_fire',label:'冷屋',note:'预览'},
  {id:'cabin_explore',label:'暖屋',note:'预览'},
  {id:'talisman_anomaly',label:'符异动',note:'预览'},
  {id:'draw_spell',label:'画符',note:'预览'},
  {id:'stabilize_talisman',label:'起飞',note:'预览'},
  {id:'rescue_penguin',label:'救企鹅',note:'预览'},
  {id:'guide_starlight',label:'失重',note:'预览'},
  {id:'balcony_door',label:'推门',note:'预览'},
  {id:'balcony_talisman',label:'阳台',note:'预览'},
  {id:'talisman_dissolve',label:'符化星河',note:'预览'},
  {id:'end0',label:'尾声一',note:'预览'},
  {id:'end1',label:'尾声二',note:'预览'},
  {id:'end2',label:'尾声三',note:'预览'},
  { id: 'act6_bloom', label: '花海', note: '第六幕' },
  { id: 'act7_world', label: '最终留念', note: '第七幕' },
];

export interface DebugChapterPanelCallbacks {
  onSelect: (chapter: DebugChapterId) => void;
}

/** A deliberately opt-in chapter switcher for local and preview QA. */
export class DebugChapterPanel {
  private root: HTMLElement;
  private body: HTMLElement;
  private toggle: HTMLButtonElement;
  private keyHandler = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() === 'd' && event.ctrlKey && event.shiftKey) {
      event.preventDefault();
      this.setExpanded(this.body.hidden);
    }
  };

  constructor(container: HTMLElement, callbacks: DebugChapterPanelCallbacks) {
    this.root = document.createElement('aside');
    this.root.className = 'debug-chapter-panel';
    this.root.setAttribute('aria-label', '调试章节切换');
    this.root.innerHTML = `
      <button type="button" class="debug-chapter-toggle" aria-expanded="false">
        <span class="debug-chapter-dot"></span>
        <span>调试</span>
      </button>
      <section class="debug-chapter-body" hidden>
        <div class="debug-chapter-head">
          <div>
            <strong>章节跳转</strong>
            <small>仅在 ?debug=1 时显示</small>
          </div>
          <button type="button" class="debug-chapter-close" aria-label="收起调试面板">×</button>
        </div>
        <div class="debug-chapter-grid">
          ${CHAPTERS.map(
            (chapter) =>
              `<button type="button" class="debug-chapter-button" data-debug-chapter="${chapter.id}">
                <span>${chapter.label}</span><small>${chapter.note}</small>
              </button>`,
          ).join('')}
        </div>
        <p class="debug-chapter-tip"><label><input id="v58Sample" type="checkbox"> 测试笔迹（未选为空白符）</label> · 独立存档</p>
      </section>
    `;
    container.appendChild(this.root);
    this.toggle = this.root.querySelector('.debug-chapter-toggle')!;
    this.body = this.root.querySelector('.debug-chapter-body')!;
    const close = this.root.querySelector<HTMLButtonElement>('.debug-chapter-close')!;

    this.toggle.addEventListener('click', () => this.setExpanded(this.body.hidden));
    close.addEventListener('click', () => this.setExpanded(false));
    this.root.querySelectorAll<HTMLButtonElement>('[data-debug-chapter]').forEach((button) => {
      button.addEventListener('click', () => {
        const chapter = button.dataset.debugChapter as DebugChapterId;
        callbacks.onSelect(chapter);
        this.setExpanded(false);
      });
    });
    document.addEventListener('keydown', this.keyHandler);
  }

  public setActive(chapter: DebugChapterId): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-debug-chapter]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.debugChapter === chapter);
    });
  }

  public setExpanded(expanded: boolean): void {
    this.body.hidden = !expanded;
    this.toggle.setAttribute('aria-expanded', String(expanded));
    this.root.classList.toggle('is-expanded', expanded);
  }

  public destroy(): void {
    document.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
  }
}
