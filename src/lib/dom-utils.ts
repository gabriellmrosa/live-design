import type {
  BoxAlign,
  ComputedSnapshot,
  ElementContext,
  ParentLayoutKind,
  RootToken,
} from './types';

export const ROOT_HOST_ID = 'livedesign-root';
export const OVERLAY_HOST_ID = 'livedesign-overlay';

/** Retorna a URL atual sem query string (?token=...) nem hash para não vazar segredos no patch. */
export function getCleanPageUrl(): string {
  try {
    const u = new URL(window.location.href);
    return `${u.origin}${u.pathname}`;
  } catch {
    return window.location.origin + window.location.pathname;
  }
}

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

/** Sobe até o HTMLElement mais próximo (ex.: clique num <path>/<svg> dentro de um <a> ou <button>). */
export function resolveHtmlElement(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Node)) return null;
  let cur: Node | null = target;
  while (cur) {
    if (cur instanceof HTMLElement) return cur;
    cur = cur.parentNode;
  }
  return null;
}

/** Converte rgb/rgba computado pelo navegador em #rrggbb (ou null se transparente). */
export function cssColorToHex(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.toLowerCase() === 'transparent') return null;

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

  const alphaRaw = rgbMatch[4];
  if (alphaRaw !== undefined) {
    const alpha = alphaRaw.endsWith('%') ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
    if (alpha <= 0) return null;
  }

  const toHex = (n: string) =>
    Math.max(0, Math.min(255, Math.round(parseFloat(n))))
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
}

/**
 * Resolve qualquer cor CSS válida para [r, g, b, a] (0..255) rasterizando 1 pixel em canvas 2D.
 * Permite comparar cores considerando transparência (rgba(0,0,0,0.5) != black).
 */
let probeCtx: CanvasRenderingContext2D | null = null;
export function resolveAnyColorToRgba(value: string): [number, number, number, number] | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && !CSS.supports('color', trimmed)) {
    return null;
  }

  if (!probeCtx) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    probeCtx = canvas.getContext('2d', { willReadFrequently: true });
  }
  if (!probeCtx) return null;

  probeCtx.clearRect(0, 0, 1, 1);
  probeCtx.fillStyle = 'rgba(0, 0, 0, 0)';
  probeCtx.fillStyle = trimmed;
  probeCtx.fillRect(0, 0, 1, 1);

  const data = probeCtx.getImageData(0, 0, 1, 1).data;
  return [data[0], data[1], data[2], data[3]];
}

/**
 * Resolve qualquer cor CSS válida (hex, rgb, hsl, oklch, oklab, color-mix, named) para #rrggbb.
 * Retorna null para strings inválidas ou totalmente transparentes.
 */
export function resolveAnyColorToHex(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'transparent') return null;

  const rgba = resolveAnyColorToRgba(trimmed);
  if (!rgba) return null;
  const [r, g, b, a] = rgba;
  // Rejeita cores 100% transparentes (ex.: rgb(0 0 0 / 0), #00000000) para não parecerem sólidas.
  if (a === 0) return null;

  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Valida se a string é uma cor CSS válida (aceita inclusive transparent). */
export function isValidCssColor(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    return CSS.supports('color', trimmed);
  }
  return resolveAnyColorToHex(trimmed) !== null;
}

function isUniqueSelector(selector: string): boolean {
  try {
    return document.querySelectorAll(selector).length === 1;
  } catch {
    return false;
  }
}

function formatSegment(el: HTMLElement, forceIndex: boolean): string {
  if (el.id) return `#${CSS.escape(el.id)}`;

  const tag = el.tagName.toLowerCase();
  const testId = el.getAttribute('data-testid');
  if (testId) return `${tag}[data-testid="${CSS.escape(testId)}"]`;

  const meaningfulClasses = Array.from(el.classList)
    .filter((c) => !c.startsWith('livedesign-') && c.length <= 40)
    .slice(0, 2);

  let segment = tag;
  if (meaningfulClasses.length > 0) {
    segment += meaningfulClasses.map((c) => `.${CSS.escape(c)}`).join('');
  }

  if (el.parentElement && (forceIndex || meaningfulClasses.length === 0)) {
    const siblings = Array.from(el.parentElement.children).filter(
      (s) => s.tagName === el.tagName,
    );
    if (siblings.length > 1) {
      segment += `:nth-of-type(${siblings.indexOf(el) + 1})`;
    }
  }

  return segment;
}

/**
 * Constrói um seletor CSS curto, legível e ÚNICO no documento.
 * Quando há elementos repetidos (ex.: cards iguais), inclui :nth-of-type() para desambiguar.
 */
export function buildStableSelector(el: HTMLElement): string {
  if (el.id) {
    const byId = `#${CSS.escape(el.id)}`;
    if (isUniqueSelector(byId)) return byId;
  }

  const testId = el.getAttribute('data-testid');
  if (testId) {
    const byTestId = `${el.tagName.toLowerCase()}[data-testid="${CSS.escape(testId)}"]`;
    if (isUniqueSelector(byTestId)) return byTestId;
  }

  // Passo 1: tenta caminho legível (sem índices desnecessários) subindo até 5 níveis.
  const chain: HTMLElement[] = [];
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement && chain.length < 6) {
    chain.unshift(cur);
    if (cur.id) break;
    cur = cur.parentElement;
  }

  const cleanParts = chain.map((node) => formatSegment(node, false));
  const cleanSelector = cleanParts.join(' > ');
  if (isUniqueSelector(cleanSelector)) {
    return cleanSelector;
  }

  // Passo 2: desambigua adicionando :nth-of-type() nos níveis que têm irmãos repetidos.
  const indexedParts = [...cleanParts];
  for (let i = chain.length - 1; i >= 0; i--) {
    indexedParts[i] = formatSegment(chain[i], true);
    const candidate = indexedParts.join(' > ');
    if (isUniqueSelector(candidate)) {
      return candidate;
    }
  }

  // Passo 3: se ainda houver ambiguidade em árvores muito fundas, sobe até o body com índices.
  const fullParts: string[] = [];
  let deep: HTMLElement | null = el;
  while (deep && deep !== document.body && deep !== document.documentElement) {
    fullParts.unshift(formatSegment(deep, true));
    if (deep.id && isUniqueSelector(fullParts.join(' > '))) break;
    deep = deep.parentElement;
  }
  return fullParts.join(' > ');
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

/** Coleta todos os TextNodes descendentes fora do DOM da extensão (para edição React-safe). */
export function collectSiteTextNodes(el: HTMLElement): Text[] {
  const result: Text[] = [];
  const walk = (node: Node) => {
    if (isOwnElement(node)) return;
    if (node.nodeType === Node.TEXT_NODE) {
      result.push(node as Text);
      return;
    }
    for (const child of Array.from(node.childNodes)) {
      walk(child);
    }
  };
  walk(el);
  return result;
}

/** Extrai o texto atual ignorando nós da própria extensão (#livedesign-root em <dialog>). */
export function getElementCopy(el: HTMLElement): string {
  const hasOwnHost = Boolean(el.querySelector?.(`#${ROOT_HOST_ID}, #${OVERLAY_HOST_ID}`));
  if (!hasOwnHost) {
    if (el.children.length === 0) {
      return el.textContent ?? '';
    }
    return el.innerText ?? el.textContent ?? '';
  }
  return collectSiteTextNodes(el)
    .map((n) => n.nodeValue ?? '')
    .join('');
}

/** Extrai o innerHTML do elemento excluindo nós da própria extensão (#livedesign-root). */
export function getElementHtml(el: HTMLElement): string {
  const hasOwnHost = Boolean(el.querySelector?.(`#${ROOT_HOST_ID}, #${OVERLAY_HOST_ID}`));
  if (!hasOwnHost) return el.innerHTML;
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(`#${ROOT_HOST_ID}, #${OVERLAY_HOST_ID}`).forEach((n) => n.remove());
  return clone.innerHTML;
}

/** Atualiza o innerHTML preservando #livedesign-root se ele estiver montado dentro de um <dialog>. */
export function setElementHtml(el: HTMLElement, nextHtml: string): void {
  const ownHost = el.querySelector<HTMLElement>(`#${ROOT_HOST_ID}`);
  if (!ownHost) {
    el.innerHTML = nextHtml;
    return;
  }
  // Remove apenas os nós do site, mantendo o host da extensão montado e focado.
  for (const child of Array.from(el.childNodes)) {
    if (!isOwnElement(child)) {
      child.remove();
    }
  }
  const tpl = document.createElement('template');
  tpl.innerHTML = nextHtml;
  el.insertBefore(tpl.content, ownHost);
}

/**
 * Atualiza o texto in-place nos TextNodes existentes sem destruir elementos filhos.
 * Preserva as referências de nós do React Fiber (evita crash NotFoundError em páginas React).
 */
export function setElementCopy(el: HTMLElement, nextText: string): void {
  const textNodes = collectSiteTextNodes(el);
  if (textNodes.length > 0) {
    textNodes[0].nodeValue = nextText;
    for (let i = 1; i < textNodes.length; i++) {
      textNodes[i].nodeValue = '';
    }
    return;
  }
  // Se não havia nenhum TextNode (elemento vazio), cria um antes de #livedesign-root se existir.
  const ownHost = el.querySelector<HTMLElement>(`#${ROOT_HOST_ID}`);
  const textNode = document.createTextNode(nextText);
  if (ownHost) {
    el.insertBefore(textNode, ownHost);
  } else {
    el.appendChild(textNode);
  }
}

/** Extrai contexto rico do elemento para o Change Ledger e export de patch. */
export function extractElementContext(el: HTMLElement): ElementContext {
  const rect = el.getBoundingClientRect();
  const ancestors = getBreadcrumbChain(el, 4)
    .slice(0, -1)
    .map((node) => getShortLabel(node));

  const rawText = getElementCopy(el).replace(/\s+/g, ' ').trim();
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

/** Detecta o layout do pai, o alinhamento horizontal atual e se o controle tem efeito real. */
export function detectBoxAlign(
  el: HTMLElement,
  cs: CSSStyleDeclaration,
  rect: DOMRect,
): { boxAlign: BoxAlign; canAlignBox: boolean; parentLayout: ParentLayoutKind } {
  const parent = el.parentElement;
  if (!parent || el === document.body || el === document.documentElement) {
    return { boxAlign: 'left', canAlignBox: false, parentLayout: 'block' };
  }

  const parentCs = window.getComputedStyle(parent);
  const pDisplay = parentCs.display;
  const pRect = parent.getBoundingClientRect();
  const pPadL = (parseFloat(parentCs.paddingLeft) || 0) + (parseFloat(parentCs.borderLeftWidth) || 0);
  const pPadR = (parseFloat(parentCs.paddingRight) || 0) + (parseFloat(parentCs.borderRightWidth) || 0);
  const parentInnerWidth = Math.max(0, pRect.width - pPadL - pPadR);
  const hasHorizontalRoom = parentInnerWidth - rect.width > 4;

  if (
    (pDisplay === 'flex' || pDisplay === 'inline-flex') &&
    parentCs.flexDirection.startsWith('column')
  ) {
    const raw = (cs.alignSelf === 'auto' ? parentCs.alignItems : cs.alignSelf).trim();
    const ml = parseFloat(cs.marginLeft) || 0;
    const mr = parseFloat(cs.marginRight) || 0;
    const hasAutoCenter = ml > 4 && mr > 4 && Math.abs(ml - mr) <= 4;
    const boxAlign: BoxAlign =
      hasAutoCenter || raw === 'center'
        ? 'center'
        : raw.endsWith('end') || raw === 'right'
          ? 'right'
          : 'left';
    return { boxAlign, canAlignBox: hasHorizontalRoom, parentLayout: 'flex-col' };
  }

  if (pDisplay === 'grid' || pDisplay === 'inline-grid') {
    const raw = cs.justifySelf === 'auto' ? parentCs.justifyItems : cs.justifySelf;
    const boxAlign: BoxAlign =
      raw === 'center'
        ? 'center'
        : raw === 'end' || raw === 'flex-end' || raw === 'self-end' || raw === 'right'
          ? 'right'
          : 'left';
    return { boxAlign, canAlignBox: hasHorizontalRoom, parentLayout: 'grid' };
  }

  // Em pai block, elementos inline/inline-block (ex.: button, span, a) não se alinham com margin: auto.
  const isInlineBox = cs.display.startsWith('inline') || cs.display === 'contents';
  const canAlignBox = !isInlineBox && hasHorizontalRoom;

  const mlInline = el.style.marginLeft.trim();
  const mrInline = el.style.marginRight.trim();
  if (mlInline === 'auto' && mrInline === 'auto') {
    return { boxAlign: 'center', canAlignBox, parentLayout: 'block' };
  }
  if (mlInline === 'auto' && mrInline !== 'auto') {
    return { boxAlign: 'right', canAlignBox, parentLayout: 'block' };
  }

  const leftGap = rect.left - (pRect.left + pPadL);
  const rightGap = pRect.right - pPadR - rect.right;

  if (leftGap > 4 && rightGap > 4 && Math.abs(leftGap - rightGap) <= 4) {
    return { boxAlign: 'center', canAlignBox, parentLayout: 'block' };
  }
  if (leftGap > 4 && rightGap <= 4) {
    return { boxAlign: 'right', canAlignBox, parentLayout: 'block' };
  }

  return { boxAlign: 'left', canAlignBox, parentLayout: 'block' };
}

/** Lê snapshot de estilos computados para preencher o Inspector. */
export function readComputedSnapshot(el: HTMLElement): ComputedSnapshot {
  const cs = window.getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  const { boxAlign, canAlignBox, parentLayout } = detectBoxAlign(el, cs, rect);
  const horizontalExtras =
    (parseFloat(cs.paddingLeft) || 0) +
    (parseFloat(cs.paddingRight) || 0) +
    (parseFloat(cs.borderLeftWidth) || 0) +
    (parseFloat(cs.borderRightWidth) || 0);

  return {
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    lineHeight: cs.lineHeight,
    letterSpacing: cs.letterSpacing,
    color: resolveAnyColorToHex(cs.color) ?? cs.color,
    textAlign: cs.textAlign,
    fontFamily: cs.fontFamily,
    // Mostra sempre a largura visual real da caixa (em content-box o campo desconta extras ao gravar).
    width: `${Math.round(rect.width)}px`,
    maxWidth: cs.maxWidth,
    height: `${Math.round(rect.height)}px`,
    boxSizing: cs.boxSizing,
    horizontalExtras: Math.round(horizontalExtras * 100) / 100,
    boxAlign,
    canAlignBox,
    parentLayout,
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
  const trimmed = value.trim();
  // Só extrai números de valores em px ou sem unidade (não converte % ou rem calado para px).
  if (!/^-?\d+(?:\.\d+)?(?:px)?$/i.test(trimmed)) return null;
  const parsed = parseFloat(trimmed);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
}

/**
 * Descobre CSS custom properties declaradas no :root / html das folhas de estilo acessíveis,
 * entrando recursivamente em @layer (Tailwind 4), @media ativa e @supports.
 */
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

  const walkRules = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        const sel = rule.selectorText || '';
        if (
          sel.includes(':root') ||
          sel.includes(':host') ||
          sel === 'html' ||
          sel.includes('[data-theme')
        ) {
          collectFromStyleDecl(rule.style);
        }
      } else if (rule instanceof CSSMediaRule) {
        try {
          if (window.matchMedia(rule.conditionText).matches) {
            walkRules(rule.cssRules);
          }
        } catch {
          walkRules(rule.cssRules);
        }
      } else if (rule instanceof CSSSupportsRule) {
        try {
          if (CSS.supports(rule.conditionText)) {
            walkRules(rule.cssRules);
          }
        } catch {
          walkRules(rule.cssRules);
        }
      } else if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) {
        // Cobre CSSLayerBlockRule (@layer theme/base do Tailwind 4) e outras grouping rules.
        walkRules((rule as CSSGroupingRule).cssRules);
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
    if (rules) walkRules(rules);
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
