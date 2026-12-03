import type { ComputedSnapshot, ElementContext, RootToken } from './types';

export const ROOT_HOST_ID = 'livedesign-root';
export const OVERLAY_HOST_ID = 'livedesign-overlay';

/** Verifica se o nó pertence à própria UI da extensão (nunca inspecionar). */
export function isOwnElement(node: EventTarget | Node | null): boolean {
  if (!node || !(node instanceof Node)) return false;
  let cur: Node | null = node;
  while (cur) {
    if (
      cur instanceof HTMLElement &&
      (cur.id === ROOT_HOST_ID || cur.id === OVERLAY_HOST_ID)
    ) {
      return true;
    }
    cur = cur.parentNode ?? (cur instanceof ShadowRoot ? cur.host : null);
  }
  return false;
}

/** Converte rgb/rgba computado pelo navegador em #rrggbb (ou null se transparente). */
export function cssColorToHex(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed === 'transparent') return null;

  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) {
    if (trimmed.length === 4) {
      const r = trimmed[1];
      const g = trimmed[2];
      const b = trimmed[3];
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return trimmed.toLowerCase();
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i,
  );
  if (!rgbMatch) return null;

  const alpha = rgbMatch[4];
  if (alpha !== undefined && parseFloat(alpha) === 0) return null;

  const toHex = (n: string) =>
    Math.max(0, Math.min(255, Math.round(parseFloat(n))))
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
}

/** Resolve qualquer cor CSS (hsl, oklch, named, var) para hex via canvas 2D. */
let probeCtx: CanvasRenderingContext2D | null = null;
export function resolveAnyColorToHex(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const direct = cssColorToHex(trimmed);
  if (direct) return direct;

  if (!probeCtx) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    probeCtx = canvas.getContext('2d');
  }
  if (!probeCtx) return null;

  // Testa se o valor é aceito como cor válida comparando contra um sentinela.
  probeCtx.fillStyle = '#010203';
  const before = probeCtx.fillStyle;
  probeCtx.fillStyle = trimmed;
  const after = probeCtx.fillStyle;
  if (after === before && trimmed.toLowerCase() !== '#010203') {
    // Segunda checagem para o caso improvável de o valor real ser #010203.
    probeCtx.fillStyle = '#fefdfc';
    probeCtx.fillStyle = trimmed;
    if (probeCtx.fillStyle === '#fefdfc') return null;
  }
  return cssColorToHex(after) ?? (after.startsWith('#') ? after.toLowerCase() : null);
}

/** Constrói um seletor CSS curto, legível e estável para a LLM achar o elemento. */
export function buildStableSelector(el: HTMLElement): string {
  if (el.id) {
    return `#${CSS.escape(el.id)}`;
  }

  const testId = el.getAttribute('data-testid');
  if (testId) {
    return `${el.tagName.toLowerCase()}[data-testid="${testId}"]`;
  }

  const parts: string[] = [];
  let current: HTMLElement | null = el;
  let depth = 0;

  while (current && current !== document.body && current !== document.documentElement && depth < 4) {
    let segment = current.tagName.toLowerCase();

    if (current.id) {
      parts.unshift(`#${CSS.escape(current.id)}`);
      break;
    }

    const currentTestId = current.getAttribute('data-testid');
    if (currentTestId) {
      parts.unshift(`${segment}[data-testid="${currentTestId}"]`);
      break;
    }

    const meaningfulClasses = Array.from(current.classList)
      .filter((c) => !c.startsWith('livedesign-') && c.length <= 40)
      .slice(0, 2);

    if (meaningfulClasses.length > 0) {
      segment += meaningfulClasses.map((c) => `.${CSS.escape(c)}`).join('');
    } else if (current.parentElement) {
      const siblings = Array.from(current.parentElement.children).filter(
        (s) => s.tagName === current!.tagName,
      );
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        segment += `:nth-of-type(${index})`;
      }
    }

    parts.unshift(segment);
    current = current.parentElement;
    depth++;
  }

  return parts.join(' > ');
}

/** Retorna um rótulo curto para breadcrumbs (ex: h1.hero-title, button#cta). */
export function getShortLabel(el: HTMLElement): string {
  const tag = el.tagName.toLowerCase();
  if (el.id) return `${tag}#${el.id}`;
  const firstClass = Array.from(el.classList).find((c) => !c.startsWith('livedesign-'));
  if (firstClass) return `${tag}.${firstClass}`;
  return tag;
}

/** Retorna cadeia de ancestrais até 4 níveis acima do elemento. */
export function getBreadcrumbChain(el: HTMLElement, maxDepth = 4): HTMLElement[] {
  const chain: HTMLElement[] = [];
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.documentElement && chain.length < maxDepth) {
    chain.unshift(cur);
    cur = cur.parentElement;
  }
  return chain;
}

const TEXT_TAGS = new Set([
  'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SPAN', 'A', 'BUTTON', 'LI',
  'LABEL', 'BLOCKQUOTE', 'FIGCAPTION', 'SMALL', 'STRONG', 'EM', 'TD', 'TH',
  'DT', 'DD', 'CAPTION', 'SUMMARY', 'LEGEND',
]);

const INLINE_RICH_TAGS = new Set([
  'SPAN', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'MARK', 'SMALL', 'A', 'BR',
  'CODE', 'SUB', 'SUP', 'ABBR', 'TIME',
]);

const TEXT_BLOCK_TAGS = new Set([
  'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'FIGCAPTION',
  'TD', 'TH', 'DT', 'DD', 'CAPTION', 'SUMMARY', 'LABEL',
]);

/** Verifica se o elemento contém filhos inline de texto (ex.: <p> com vários <span>). */
export function hasInlineRichChildren(el: HTMLElement): boolean {
  if (el.children.length === 0) return false;
  return Array.from(el.children).every((child) => INLINE_RICH_TAGS.has(child.tagName));
}

/**
 * Quando o usuário clica num <span> interno de um parágrafo estilizado (ex.: Framer/Tailwind),
 * sobe para o bloco de texto pai (<p>, <h1>..<h6>) por padrão — igual seleção de grupo no Figma.
 * Com Alt/Cmd/Ctrl pressionado, mantém o deep-select no <span> exato.
 */
export function resolveSmartSelectionTarget(
  el: HTMLElement,
  deepSelect: boolean,
): HTMLElement {
  if (deepSelect) return el;
  if (!INLINE_RICH_TAGS.has(el.tagName)) return el;

  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (TEXT_BLOCK_TAGS.has(cur.tagName) && hasInlineRichChildren(cur)) {
      return cur;
    }
    if (!INLINE_RICH_TAGS.has(cur.tagName)) break;
    cur = cur.parentElement;
  }
  return el;
}

/** Verifica se o elemento contém texto editável diretamente (folha de texto ou inline simples). */
export function isEditableTextElement(el: HTMLElement): boolean {
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'IMG' || el.tagName === 'SVG') {
    return false;
  }
  if (hasInlineRichChildren(el) && (el.textContent?.trim().length ?? 0) > 0) {
    return true;
  }
  const hasDirectText = Array.from(el.childNodes).some(
    (n) => n.nodeType === Node.TEXT_NODE && (n.textContent?.trim().length ?? 0) > 0,
  );
  if (hasDirectText) return true;
  // Mantém editável mesmo quando o usuário apaga todo o texto para reescrever o parágrafo.
  if (el.children.length === 0 && TEXT_TAGS.has(el.tagName)) return true;
  return el.children.length === 0 && (el.textContent?.trim().length ?? 0) > 0;
}

/** Extrai o texto atual preservando espaços finais (textContent em folhas evita colapso do innerText). */
export function getElementCopy(el: HTMLElement): string {
  if (el.children.length === 0) {
    return el.textContent ?? '';
  }
  return el.innerText ?? el.textContent ?? '';
}

/** Extrai o innerHTML do elemento para edição preservando <span>/<strong>/<a>. */
export function getElementHtml(el: HTMLElement): string {
  return el.innerHTML;
}

/** Atualiza o innerHTML do elemento. */
export function setElementHtml(el: HTMLElement, nextHtml: string): void {
  el.innerHTML = nextHtml;
}

/** Atualiza o texto do elemento preservando filhos quando possível. */
export function setElementCopy(el: HTMLElement, nextText: string): void {
  const textNodes = Array.from(el.childNodes).filter(
    (n) => n.nodeType === Node.TEXT_NODE && (n.textContent?.trim().length ?? 0) > 0,
  );

  if (el.children.length === 0) {
    el.textContent = nextText;
  } else if (textNodes.length === 1) {
    textNodes[0].textContent = nextText;
  } else {
    el.innerText = nextText;
  }
}

/** Extrai contexto rico do elemento para o Change Ledger e export de patch. */
export function extractElementContext(el: HTMLElement): ElementContext {
  const rect = el.getBoundingClientRect();
  const ancestors = getBreadcrumbChain(el, 4)
    .slice(0, -1)
    .map((node) => getShortLabel(node));

  const rawText = getElementCopy(el).replace(/\s+/g, ' ');
  const textPreview = rawText.length > 80 ? `${rawText.slice(0, 77)}...` : rawText;

  return {
    selector: buildStableSelector(el),
    tag: el.tagName.toLowerCase(),
    id: el.id || null,
    testId: el.getAttribute('data-testid'),
    classes: Array.from(el.classList).filter((c) => !c.startsWith('livedesign-')),
    textPreview,
    ancestors,
    rect: {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
  };
}

/** Lê snapshot de estilos computados para preencher o Inspector. */
export function readComputedSnapshot(el: HTMLElement): ComputedSnapshot {
  const cs = window.getComputedStyle(el);
  return {
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    lineHeight: cs.lineHeight,
    letterSpacing: cs.letterSpacing,
    color: cssColorToHex(cs.color) ?? cs.color,
    textAlign: cs.textAlign,
    fontFamily: cs.fontFamily,
    width: el.style.width || `${Math.round(el.getBoundingClientRect().width)}px`,
    maxWidth: cs.maxWidth,
    height: el.style.height || `${Math.round(el.getBoundingClientRect().height)}px`,
    display: cs.display,
    gap: cs.gap === 'normal' ? '0px' : cs.gap,
    borderRadius: cs.borderRadius,
    paddingTop: cs.paddingTop,
    paddingRight: cs.paddingRight,
    paddingBottom: cs.paddingBottom,
    paddingLeft: cs.paddingLeft,
    marginTop: cs.marginTop,
    marginRight: cs.marginRight,
    marginBottom: cs.marginBottom,
    marginLeft: cs.marginLeft,
  };
}

/** Extrai o valor numérico em px (ou número puro) de uma string CSS. */
export function parseNumericCss(value: string): number | null {
  if (!value || value === 'normal' || value === 'none' || value === 'auto') return null;
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
}

/** Descobre CSS custom properties declaradas no :root / html das folhas de estilo acessíveis. */
export function discoverRootCssVariables(): RootToken[] {
  const varMap = new Map<string, string>();
  const rootStyle = window.getComputedStyle(document.documentElement);

  const collectFromStyleDecl = (decl: CSSStyleDeclaration) => {
    for (let i = 0; i < decl.length; i++) {
      const prop = decl[i];
      if (prop.startsWith('--') && !prop.startsWith('--livedesign-')) {
        varMap.set(prop, decl.getPropertyValue(prop).trim());
      }
    }
  };

  // Inline styles no <html>
  collectFromStyleDecl(document.documentElement.style);

  // Varredura em document.styleSheets (ignora cross-origin que lançam SecurityError)
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    if (!rules) continue;

    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        const sel = rule.selectorText || '';
        if (sel.includes(':root') || sel === 'html' || sel.includes('[data-theme')) {
          collectFromStyleDecl(rule.style);
        }
      }
    }
  }

  const tokens: RootToken[] = [];
  for (const [name, rawValue] of varMap.entries()) {
    const computedValue = rootStyle.getPropertyValue(name).trim() || rawValue;
    if (!computedValue) continue;

    const hexColor = resolveAnyColorToHex(computedValue);
    let kind: RootToken['kind'] = 'other';
    if (hexColor) {
      kind = 'color';
    } else if (/^-?[\d.]+(px|rem|em|%|vw|vh)$/.test(computedValue)) {
      kind = 'size';
    }

    tokens.push({
      name,
      rawValue,
      computedValue,
      kind,
      hexColor,
    });
  }

  // Ordena: cores primeiro, depois tamanhos, depois outros, alfabeticamente dentro de cada grupo.
  const order = { color: 0, size: 1, other: 2 };
  tokens.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  return tokens;
}
