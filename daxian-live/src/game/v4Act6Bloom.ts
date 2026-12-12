import { CHRISTMAS_LETTER } from './christmasLetter';
import { AlpineAudio, AlpineView, preloadValley } from './alpineView';
import '../styles/alpine.css';
interface Callbacks extends AlpineAudio {
  onSound?: (sfx: 'glint' | 'magic' | 'christmas' | 'stamp') => void;
  onBloomPhotoSaved?: (url: string) => void;
  onMoment?: (text: string) => void;
  onComplete: () => void;
}
interface Options {
  stage?: 'dawn' | 'opening';
  checkpoint?: (stage: 'dawn' | 'opening') => void;
  letterOnly?: boolean;
  onExitRevisit?: () => void;
}
export class V4Act6BloomOverlay {
  private root = document.createElement('div');
  private letterSlot = document.createElement('div');
  private view?: AlpineView;
  constructor(
    container: HTMLElement,
    private cb: Callbacks,
    private opts: Options = {},
  ) {
    this.root.className = 'v4-overlay alpineView';
    this.root.onpointerdown = (e) => e.stopPropagation();
    container.appendChild(this.root);
    this.cb.score?.('quiet');
    if (!opts.letterOnly) preloadValley();
    if (opts.stage) this.dawn(opts.stage);
    else this.openLetter();
  }
  private dawn(stage: 'dawn' | 'opening') {
    this.letterSlot.remove();
    this.view = new AlpineView(
      this.root,
      this.cb,
      stage,
      () => this.opts.checkpoint?.('opening'),
      () => this.cb.onComplete(),
    );
    const sound = document.createElement('button');
    sound.className = 'valleySound';
    sound.textContent = this.cb.isMuted?.() ? '开启声音' : '静音';
    sound.onclick = () => {
      sound.textContent = this.cb.onToggleMute?.() ? '开启声音' : '静音';
    };
    this.root.appendChild(sound);
    if (this.opts.onExitRevisit) {
      const exit = document.createElement('button');
      exit.className = 'valleyExit';
      exit.textContent = '返回留念';
      exit.onclick = this.opts.onExitRevisit;
      this.root.appendChild(exit);
    }
  }
  private openLetter() {
    this.letterSlot.className = 'a6-letter-modal';
    this.letterSlot.id = 'a6LetterSlot';
    this.root.appendChild(this.letterSlot);
    this.cb.onSound?.('glint');
    const L = CHRISTMAS_LETTER;
    this.letterSlot.innerHTML = `
      <div class="a6-letter-card">
        <div class="a6-wax-seal">🎄</div>
        <div class="a6-letter-kicker">${this.escapeHtml(L.envelopeLabel)}</div>
        <h3 class="a6-letter-title">${this.escapeHtml(L.title)}</h3>
        <div class="a6-letter-body">
          <p class="salutation">${this.escapeHtml(L.salutation)}</p>
          ${L.paragraphs.map((p) => `<p>${this.escapeHtml(p)}</p>`).join('')}
          <p class="closing">${this.escapeHtml(L.closing)}</p>
        </div>
        <div class="a6-letter-sign">
          <div>${this.escapeHtml(L.signature)}</div>
          <span>${this.escapeHtml(L.date)}</span>
        </div>
        <div class="a6-letter-footer">

          <button type="button" class="btn-gold a6-finish-btn" id="a6FinishBtn">${this.opts.letterOnly ? '收好来信 · 返回花谷' : '收好这封信'}</button>
        </div>
      </div>`;
    this.letterSlot.querySelector('#a6FinishBtn')!.addEventListener(
      'click',
      () => {
        if (this.opts.letterOnly) return this.cb.onComplete();
        this.opts.checkpoint?.('dawn');
        this.dawn('dawn');
      },
      { once: true },
    );
  }
  private escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  destroy() {
    this.view?.destroy();
    this.root.remove();
    this.cb.score?.('quiet');
  }
}
