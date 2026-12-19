/**
 * Interactive Cinnabar Ink Talisman Drawing Overlay ("亲自执笔写符").
 * Smooth touch + mouse calligraphy brush on authentic yellow Taoist talisman paper.
 */
export interface TalismanResult {
  dataUrl: string;
  strokeCount: number;
  label: string;
}

const PRESET_MOTIFS = [
  { id: 'free', name: '随心乱画', guide: '' },
  { id: 'rich', name: '平安发大财', guide: '平安发大财' },
  { id: 'pig', name: '猪神护体', guide: '猪神护体' },
  { id: 'mute', name: '退退退', guide: '退退退' },
];

export class TalismanDrawer {
  private overlay: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private drawing = false;
  private lastPt: { x: number; y: number } | null = null;
  private strokeCount = 0;
  private activeGuide = '';
  private activeLabel = '大仙亲笔灵符';
  private armedAt = 0;
  private onComplete: (result: TalismanResult) => void;
  private onCancel: () => void;
  private onUseBlank?: () => void;

  constructor(
    container: HTMLElement,
    onComplete: (result: TalismanResult) => void,
    onCancel: () => void,
    options?: { onUseBlank?: () => void }
  ) {
    this.onComplete = onComplete;
    this.onCancel = onCancel;
    this.onUseBlank = options?.onUseBlank;
    this.armedAt = performance.now() + 360;

    this.overlay = document.createElement('div');
    this.overlay.className = 'talisman-modal';
    this.overlay.innerHTML = `
      <div class="talisman-card">
        <div class="talisman-head">
          <div class="talisman-title">大仙亲自执笔写符</div>
          <button type="button" class="icon-close-btn" data-action="close" aria-label="关闭">✕</button>
        </div>
        <div class="talisman-presets">
          ${PRESET_MOTIFS.map(
            (m, i) =>
              `<button type="button" class="preset-pill ${i === 0 ? 'active' : ''}" data-guide="${m.guide}" data-name="${m.name}">${m.name}</button>`
          ).join('')}
        </div>
        <div class="talisman-stage">
          <canvas width="320" height="480" class="talisman-canvas"></canvas>
          <div class="talisman-hint" aria-live="polite">用手指或鼠标在黄符上挥毫泼墨，字越狂越灵。</div>
        </div>
        <div class="talisman-actions">
          <button type="button" class="btn-ghost" data-action="clear">重写一张</button>
          <button type="button" class="btn-gold" data-action="stamp">${this.onUseBlank ? '盖「大仙印」出发' : '盖「大仙印」成符'}</button>
          ${this.onUseBlank ? '<button type="button" class="btn-ghost" data-action="blank">先用空白黄符</button>' : ''}
        </div>
      </div>
    `;

    container.appendChild(this.overlay);
    this.canvas = this.overlay.querySelector('.talisman-canvas') as HTMLCanvasElement;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Talisman canvas 2D context unavailable');
    this.ctx = ctx;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(320 * dpr);
    this.canvas.height = Math.round(480 * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.drawBasePaper();
    this.bindEvents();
  }

  private drawBasePaper(): void {
    const ctx = this.ctx;
    const w = 320;
    const h = 480;

    // Warm antique golden talisman parchment
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#f8d264');
    grad.addColorStop(0.5, '#f2bd41');
    grad.addColorStop(1, '#e19d26');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle paper fiber grain lines
    ctx.strokeStyle = 'rgba(138, 82, 12, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 36; i++) {
      const y = (i / 36) * h + Math.sin(i) * 4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Ornate traditional cinnabar inner border
    ctx.strokeStyle = 'rgba(182, 29, 34, 0.72)';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(21, 21, w - 42, h - 42);

    // Top mystical 3-curl Taoist header (敕令)
    ctx.strokeStyle = 'rgba(182, 29, 34, 0.88)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(96, 56);
    ctx.quadraticCurveTo(118, 34, 134, 56);
    ctx.quadraticCurveTo(160, 28, 186, 56);
    ctx.quadraticCurveTo(202, 34, 224, 56);
    ctx.stroke();

    ctx.fillStyle = 'rgba(182, 29, 34, 0.78)';
    ctx.font = '700 22px "STKaiti", "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('笑死了大仙 · 敕令', w / 2, 88);

    // Faint tracing guide if preset selected
    if (this.activeGuide) {
      ctx.save();
      ctx.fillStyle = 'rgba(165, 28, 34, 0.16)';
      ctx.font = '700 62px "STKaiti", "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chars = Array.from(this.activeGuide);
      const startY = 152;
      const step = Math.min(64, 260 / Math.max(1, chars.length));
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, w / 2, startY + idx * step);
      });
      ctx.restore();
    }
  }

  private getCanvasPoint(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 320,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 480,
    };
  }

  private bindEvents(): void {
    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (performance.now() < this.armedAt) return;
      this.canvas.setPointerCapture(e.pointerId);
      this.drawing = true;
      this.lastPt = this.getCanvasPoint(e);
      this.strokeCount++;
      // A tap is a real ink mark too; never count an invisible pointer event as handwriting.
      this.ctx.fillStyle = '#c1121f';
      this.ctx.beginPath();
      this.ctx.arc(this.lastPt.x, this.lastPt.y, 4.5, 0, Math.PI * 2);
      this.ctx.fill();
      const hint = this.overlay.querySelector('.talisman-hint') as HTMLElement | null;
      if (hint) hint.style.opacity = '0';
    };

    const onMove = (e: PointerEvent) => {
      if (!this.drawing || !this.lastPt) return;
      e.preventDefault();
      const pt = this.getCanvasPoint(e);
      const dist = Math.hypot(pt.x - this.lastPt.x, pt.y - this.lastPt.y);
      const width = Math.max(4.5, Math.min(13, 12.5 - dist * 0.16));

      this.ctx.strokeStyle = '#c1121f';
      this.ctx.lineWidth = width;
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';
      this.ctx.beginPath();
      this.ctx.moveTo(this.lastPt.x, this.lastPt.y);
      this.ctx.lineTo(pt.x, pt.y);
      this.ctx.stroke();

      // Subtle dry-brush splash accent
      if (dist > 6) {
        this.ctx.fillStyle = 'rgba(193, 18, 31, 0.35)';
        this.ctx.beginPath();
        this.ctx.arc(pt.x + (Math.random() - 0.5) * 6, pt.y + (Math.random() - 0.5) * 6, 1.8, 0, Math.PI * 2);
        this.ctx.fill();
      }
      this.lastPt = pt;
    };

    const onUp = () => {
      this.drawing = false;
      this.lastPt = null;
    };

    this.canvas.addEventListener('pointerdown', onDown);
    this.canvas.addEventListener('pointermove', onMove);
    this.canvas.addEventListener('pointerup', onUp);
    this.canvas.addEventListener('pointercancel', onUp);

    this.overlay.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.overlay.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() < this.armedAt) {
        e.preventDefault();
        return;
      }
      const target = (e.target as HTMLElement).closest('button');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'close') {
        this.destroy();
        this.onCancel();
      } else if (action === 'clear') {
        this.strokeCount = 0;
        this.drawBasePaper();
      } else if (action === 'stamp') {
        this.stampAndFinish();
      } else if (action === 'blank' && this.onUseBlank) {
        const onUseBlank = this.onUseBlank;
        this.destroy();
        onUseBlank();
      } else if (target.classList.contains('preset-pill')) {
        this.overlay.querySelectorAll('.preset-pill').forEach((el) => el.classList.remove('active'));
        target.classList.add('active');
        this.activeGuide = target.dataset.guide || '';
        this.activeLabel = target.dataset.name || '大仙亲笔灵符';
        this.strokeCount = 0;
        this.drawBasePaper();
      }
    });
  }

  private stampAndFinish(): void {
    // Never fabricate handwriting on an untouched talisman.
    if (this.strokeCount === 0) {
      const hint = this.overlay.querySelector('.talisman-hint') as HTMLElement | null;
      if (hint) {
        hint.style.opacity = '1';
        hint.textContent = this.onUseBlank
          ? '还没落笔呢，随便划两笔，或者点下方直接用空白黄符。'
          : '还没落笔呢，随便划两笔。';
      }
      return;
    }

    // Stamp authentic square cinnabar seal 「大仙印」 at bottom-right!
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(232, 404);
    ctx.rotate(-0.08);
    ctx.fillStyle = 'rgba(196, 18, 28, 0.92)';
    ctx.strokeStyle = '#fff0c2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-34, -34, 68, 68, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffefba';
    ctx.font = '700 24px "STKaiti", "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('大仙', 0, -11);
    ctx.fillText('亲印', 0, 15);
    ctx.restore();

    const dataUrl = this.canvas.toDataURL('image/png');
    const result: TalismanResult = {
      dataUrl,
      strokeCount: this.strokeCount,
      label: this.activeLabel,
    };
    this.destroy();
    this.onComplete(result);
  }

  public destroy(): void {
    this.overlay.remove();
  }
}
