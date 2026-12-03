import {
  extractElementContext,
  getCleanPageUrl,
  getElementCopy,
  getElementHtml,
  resolveAnyColorToRgba,
  setElementCopy,
  setElementHtml,
} from './dom-utils';
import type {
  ChangeRecord,
  CopyChangeRecord,
  RemoveChangeRecord,
  StyleChangeRecord,
  TokenChangeRecord,
} from './types';

// Mapa de identificação estável por elemento durante a sessão para agrupar edições.
const elementIds = new WeakMap<HTMLElement, number>();
let nextElementId = 1;

function getElementSessionId(el: HTMLElement): number {
  let id = elementIds.get(el);
  if (!id) {
    id = nextElementId++;
    elementIds.set(el, id);
  }
  return id;
}

/** Compara dois valores CSS normalizando cores com canal alpha (rgba(0,0,0,0.5) != black). */
function areCssValuesEquivalent(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (normA === normB) return true;

  const rgbaA = resolveAnyColorToRgba(normA);
  const rgbaB = resolveAnyColorToRgba(normB);
  if (rgbaA && rgbaB) {
    return (
      rgbaA[0] === rgbaB[0] &&
      rgbaA[1] === rgbaB[1] &&
      rgbaA[2] === rgbaB[2] &&
      rgbaA[3] === rgbaB[3]
    );
  }

  return false;
}

/** Aplica uma mudança de estilo inline no elemento e retorna a lista atualizada de mudanças. */
export function applyStyleChange(
  changes: ChangeRecord[],
  el: HTMLElement,
  property: string,
  nextValue: string,
): ChangeRecord[] {
  const elId = getElementSessionId(el);
  const recordId = `style:${elId}:${property}`;
  const existing = changes.find((c): c is StyleChangeRecord => c.id === recordId);

  const beforeComputed =
    existing?.beforeComputed ?? window.getComputedStyle(el).getPropertyValue(property).trim();
  const beforeInline = existing?.beforeInline ?? el.style.getPropertyValue(property);
  const beforeInlinePriority =
    existing?.beforeInlinePriority ?? el.style.getPropertyPriority(property);

  // Aplica no DOM ao vivo com prioridade importante para vencer utilitários como Tailwind.
  el.style.setProperty(property, nextValue, 'important');

  // Se o valor voltou ao original (comparando cores normalizadas), restaura inline + prioridade.
  if (areCssValuesEquivalent(nextValue, beforeComputed)) {
    if (beforeInline) {
      el.style.setProperty(property, beforeInline, beforeInlinePriority);
    } else {
      el.style.removeProperty(property);
    }
    return changes.filter((c) => c.id !== recordId);
  }

  const record: StyleChangeRecord = {
    id: recordId,
    kind: 'style',
    pageUrl: existing?.pageUrl ?? getCleanPageUrl(),
    element: el,
    context: extractElementContext(el),
    property,
    beforeComputed,
    beforeInline,
    beforeInlinePriority,
    after: nextValue,
    timestamp: Date.now(),
  };

  if (existing) {
    return changes.map((c) => (c.id === recordId ? record : c));
  }
  return [...changes, record];
}

/**
 * Aplica uma mudança de copy (texto puro ou innerHTML) no elemento e retorna o ledger atualizado.
 * Sempre preserva `beforeHtml` original para desfazer com formatação intacta.
 * `explicitBeforeHtml` permite registrar edições feitas inline via contentEditable antes do blur.
 */
export function applyCopyChange(
  changes: ChangeRecord[],
  el: HTMLElement,
  nextValue: string,
  isHtml = false,
  explicitBeforeHtml?: string,
): ChangeRecord[] {
  const elId = getElementSessionId(el);
  const recordId = `copy:${elId}`;
  const existing = changes.find((c): c is CopyChangeRecord => c.id === recordId);

  const beforeHtml = existing?.beforeHtml ?? explicitBeforeHtml ?? getElementHtml(el);
  const before = existing?.before ?? (isHtml ? beforeHtml : getElementCopy(el));
  const effectiveIsHtml = existing?.isHtml ?? isHtml;

  // Quando veio de edição inline (explicitBeforeHtml), o DOM já possui o novo HTML.
  if (explicitBeforeHtml === undefined) {
    if (isHtml) {
      setElementHtml(el, nextValue);
    } else {
      setElementCopy(el, nextValue);
    }
  }

  const revertedToOriginal = isHtml
    ? nextValue === beforeHtml
    : nextValue === before && el.innerHTML === beforeHtml;

  if (revertedToOriginal) {
    setElementHtml(el, beforeHtml);
    return changes.filter((c) => c.id !== recordId);
  }

  const record: CopyChangeRecord = {
    id: recordId,
    kind: 'copy',
    pageUrl: existing?.pageUrl ?? getCleanPageUrl(),
    element: el,
    context: extractElementContext(el),
    before,
    beforeHtml,
    after: nextValue,
    isHtml: effectiveIsHtml || isHtml,
    timestamp: Date.now(),
  };

  if (existing) {
    return changes.map((c) => (c.id === recordId ? record : c));
  }
  return [...changes, record];
}

/** Aplica uma mudança em CSS variable no :root e retorna a lista atualizada de mudanças. */
export function applyTokenChange(
  changes: ChangeRecord[],
  tokenName: string,
  nextValue: string,
): ChangeRecord[] {
  const recordId = `token:${tokenName}`;
  const existing = changes.find((c): c is TokenChangeRecord => c.id === recordId);

  const root = document.documentElement;
  const before =
    existing?.before ?? window.getComputedStyle(root).getPropertyValue(tokenName).trim();
  const beforeInline = existing?.beforeInline ?? root.style.getPropertyValue(tokenName);
  const beforeInlinePriority =
    existing?.beforeInlinePriority ?? root.style.getPropertyPriority(tokenName);

  root.style.setProperty(tokenName, nextValue);

  if (areCssValuesEquivalent(nextValue, before)) {
    if (beforeInline) {
      root.style.setProperty(tokenName, beforeInline, beforeInlinePriority);
    } else {
      root.style.removeProperty(tokenName);
    }
    return changes.filter((c) => c.id !== recordId);
  }

  const record: TokenChangeRecord = {
    id: recordId,
    kind: 'token',
    pageUrl: existing?.pageUrl ?? getCleanPageUrl(),
    tokenName,
    before,
    beforeInline,
    beforeInlinePriority,
    after: nextValue,
    timestamp: Date.now(),
  };

  if (existing) {
    return changes.map((c) => (c.id === recordId ? record : c));
  }
  return [...changes, record];
}

/**
 * Oculta o elemento no DOM real (display: none !important) para manter Undo/Reset 100% fiel,
 * mas registra como remoção semântica para o Publish pedir à IA remover do código-fonte.
 */
export function applyRemoveChange(
  changes: ChangeRecord[],
  el: HTMLElement,
): ChangeRecord[] {
  if (el === document.body || el === document.documentElement) return changes;

  const elId = getElementSessionId(el);
  const recordId = `remove:${elId}`;
  const existing = changes.find((c): c is RemoveChangeRecord => c.id === recordId);

  const beforeDisplay = existing?.beforeDisplay ?? el.style.getPropertyValue('display');
  const beforeDisplayPriority =
    existing?.beforeDisplayPriority ?? el.style.getPropertyPriority('display');

  // Extrai contexto ANTES de ocultar para preservar dimensões e seletor reais.
  const context = existing?.context ?? extractElementContext(el);

  el.style.setProperty('display', 'none', 'important');

  const record: RemoveChangeRecord = {
    id: recordId,
    kind: 'remove',
    pageUrl: existing?.pageUrl ?? getCleanPageUrl(),
    element: el,
    context,
    beforeDisplay,
    beforeDisplayPriority,
    timestamp: Date.now(),
  };

  if (existing) {
    return changes.map((c) => (c.id === recordId ? record : c));
  }
  return [...changes, record];
}

function resolveElementForRevert(
  element: HTMLElement,
  selector: string,
  pageUrl: string,
): HTMLElement | null {
  if (element.isConnected) return element;
  // Só busca pelo seletor se ainda estivermos na mesma rota (evita alterar outra página em SPAs).
  if (pageUrl !== getCleanPageUrl()) return null;
  try {
    return document.querySelector<HTMLElement>(selector);
  } catch {
    return null;
  }
}

/** Desfaz uma alteração específica no DOM real e remove do ledger. */
export function revertChange(changes: ChangeRecord[], id: string): ChangeRecord[] {
  const target = changes.find((c) => c.id === id);
  if (!target) return changes;

  if (target.kind === 'style') {
    const el = resolveElementForRevert(target.element, target.context.selector, target.pageUrl);
    if (el) {
      if (target.beforeInline) {
        el.style.setProperty(target.property, target.beforeInline, target.beforeInlinePriority);
      } else {
        el.style.removeProperty(target.property);
      }
    }
  } else if (target.kind === 'copy') {
    // Sempre restaura o innerHTML original (devolve negrito/itálico/spans mesmo após edição em modo Text).
    const el = resolveElementForRevert(target.element, target.context.selector, target.pageUrl);
    if (el) {
      setElementHtml(el, target.beforeHtml);
    }
  } else if (target.kind === 'remove') {
    const el = resolveElementForRevert(target.element, target.context.selector, target.pageUrl);
    if (el) {
      if (target.beforeDisplay) {
        el.style.setProperty('display', target.beforeDisplay, target.beforeDisplayPriority);
      } else {
        el.style.removeProperty('display');
      }
    }
  } else if (target.kind === 'token') {
    const root = document.documentElement;
    if (target.beforeInline) {
      root.style.setProperty(target.tokenName, target.beforeInline, target.beforeInlinePriority);
    } else {
      root.style.removeProperty(target.tokenName);
    }
  }

  return changes.filter((c) => c.id !== id);
}

/**
 * Desfaz todas as alterações sem deixar resíduos.
 * Reverte copy primeiro (restaurando a árvore DOM original) e depois estilos (alcançando filhos recriados).
 */
export function revertAllChanges(changes: ChangeRecord[]): ChangeRecord[] {
  let current = changes;
  const copyIds = changes.filter((c) => c.kind === 'copy').map((c) => c.id).reverse();
  const restIds = changes.filter((c) => c.kind !== 'copy').map((c) => c.id).reverse();

  for (const id of [...copyIds, ...restIds]) {
    current = revertChange(current, id);
  }
  return [];
}
