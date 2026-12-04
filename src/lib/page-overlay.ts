import { getShortLabel, OVERLAY_HOST_ID } from './dom-utils';

/**
 * Overlay visual leve montado em Shadow DOM separado (pointer-events: none).
 * Desenha hover box, selection box e badge de dimensões estilo Figma sem tocar no DOM do site.
 */
export class PageOverlay {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private hoverBox: HTMLDivElement;
  private hoverBadge: HTMLDivElement;
  private selectBox: HTMLDivElement;
  private selectBadge: HTMLDivElement;
  private hoveredEl: HTMLElement | null = null;
  private selectedEl: HTMLElement | null = null;
  private rafId: number | null = null;

  constructor() {
    const existing = document.getElementById(OVERLAY_HOST_ID);
    if (existing) existing.remove();

    this.host = document.createElement('div');
    this.host.id = OVERLAY_HOST_ID;
    this.host.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:2147483646;margin:0;padding:0;';

    this.shadow = this.host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; }
      .box {
        position: fixed;
        pointer-events: none;
        display: none;
        top: 0;
        left: 0;
        will-change: transform, width, height;
      }
      .hover-box {
        border: 1px solid #38bdf8;
        background: rgba(56, 189, 248, 0.06);
      }
      .select-box {
        border: 1.5px solid #38bdf8;
        background: transparent;
      }
      .handle {
        position: absolute;
        width: 6px;
        height: 6px;
        background: #f4f4f6;
        border: 1px solid #38bdf8;
      }
      .handle.tl { top: -3px; left: -3px; }
      .handle.tr { top: -3px; right: -3px; }
      .handle.bl { bottom: -3px; left: -3px; }
      .handle.br { bottom: -3px; right: -3px; }
      .badge {
        position: absolute;
        top: -24px;
        left: -1px;
        height: 20px;
        padding: 0 6px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border-radius: 4px;
        font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
        font-size: 11px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
        letter-spacing: 0.01em;
      }
      .hover-badge {
        background: #1c1c1e;
        color: #f4f4f6;
        border: 1px solid #3e3e44;
      }
      .select-badge {
        background: #38bdf8;
        color: #121212;
        font-weight: 600;
      }
    `;

    this.hoverBox = document.createElement('div');
    this.hoverBox.className = 'box hover-box';
    this.hoverBadge = document.createElement('div');
    this.hoverBadge.className = 'badge hover-badge';
    this.hoverBox.appendChild(this.hoverBadge);

    this.selectBox = document.createElement('div');
    this.selectBox.className = 'box select-box';
    this.selectBadge = document.createElement('div');
    this.selectBadge.className = 'badge select-badge';
    this.selectBox.appendChild(this.selectBadge);

    for (const pos of ['tl', 'tr', 'bl', 'br']) {
      const h = document.createElement('span');
      h.className = `handle ${pos}`;
      this.selectBox.appendChild(h);
    }

    this.shadow.append(style, this.hoverBox, this.selectBox);
    document.documentElement.appendChild(this.host);
  }

  setHovered(el: HTMLElement | null): void {
    this.hoveredEl = el;
    this.scheduleRender();
  }

  setSelected(el: HTMLElement | null): void {
    this.selectedEl = el;
    this.scheduleRender();
  }

  setVisible(visible: boolean): void {
    this.host.style.display = visible ? 'block' : 'none';
    if (visible) this.scheduleRender();
  }

  refresh(): void {
    this.scheduleRender();
  }

  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.host.remove();
  }

  private scheduleRender(): void {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.paintBox(this.hoverBox, this.hoverBadge, this.hoveredEl && this.hoveredEl !== this.selectedEl ? this.hoveredEl : null);
      this.paintBox(this.selectBox, this.selectBadge, this.selectedEl);
    });
  }

  private paintBox(box: HTMLDivElement, badge: HTMLDivElement, el: HTMLElement | null): void {
    if (!el || !el.isConnected) {
      box.style.display = 'none';
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      box.style.display = 'none';
      return;
    }

    box.style.display = 'block';
    box.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;

    // Se estiver muito perto do topo da viewport, joga o badge pra baixo da caixa.
    badge.style.top = rect.top < 26 ? `${rect.height + 4}px` : '-22px';
    badge.textContent = `${getShortLabel(el)} · ${Math.round(rect.width)} × ${Math.round(rect.height)}`;
  }
}
