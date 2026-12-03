import {
  extractElementContext,
  getElementCopy,
  getElementHtml,
  setElementCopy,
  setElementHtml,
} from './dom-utils';
import type {
  ChangeRecord,
  CopyChangeRecord,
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

  // Aplica no DOM ao vivo com prioridade importante para vencer utilitários como Tailwind.
  el.style.setProperty(property, nextValue, 'important');

  // Se o valor voltou ao original, restaura o inline anterior e remove do ledger.
  if (nextValue.trim() === beforeComputed.trim()) {
    if (beforeInline) {
      el.style.setProperty(property, beforeInline);
    } else {
      el.style.removeProperty(property);
    }
    return changes.filter((c) => c.id !== recordId);
  }

  const record: StyleChangeRecord = {
    id: recordId,
    kind: 'style',
    element: el,
    context: extractElementContext(el),
    property,
    beforeComputed,
    beforeInline,
    after: nextValue,
    timestamp: Date.now(),
  };

  if (existing) {
    return changes.map((c) => (c.id === recordId ? record : c));
  }
  return [...changes, record];
}

/** Aplica uma mudança de copy (texto puro ou innerHTML) no elemento e retorna o ledger atualizado. */
export function applyCopyChange(
  changes: ChangeRecord[],
  el: HTMLElement,
  nextValue: string,
  isHtml = false,
): ChangeRecord[] {
  const elId = getElementSessionId(el);
  const recordId = `copy:${elId}`;
  const existing = changes.find((c): c is CopyChangeRecord => c.id === recordId);

  const before = existing?.before ?? (isHtml ? getElementHtml(el) : getElementCopy(el));
  const effectiveIsHtml = existing?.isHtml ?? isHtml;

  if (isHtml) {
    setElementHtml(el, nextValue);
  } else {
    setElementCopy(el, nextValue);
  }

  if (nextValue === before) {
    return changes.filter((c) => c.id !== recordId);
  }

  const record: CopyChangeRecord = {
    id: recordId,
    kind: 'copy',
    element: el,
    context: extractElementContext(el),
    before,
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

  root.style.setProperty(tokenName, nextValue);

  if (nextValue.trim() === before.trim()) {
    if (beforeInline) {
      root.style.setProperty(tokenName, beforeInline);
    } else {
      root.style.removeProperty(tokenName);
    }
    return changes.filter((c) => c.id !== recordId);
  }

  const record: TokenChangeRecord = {
    id: recordId,
    kind: 'token',
    tokenName,
    before,
    beforeInline,
    after: nextValue,
    timestamp: Date.now(),
  };

  if (existing) {
    return changes.map((c) => (c.id === recordId ? record : c));
  }
  return [...changes, record];
}

/** Desfaz uma alteração específica no DOM real e remove do ledger. */
export function revertChange(changes: ChangeRecord[], id: string): ChangeRecord[] {
  const target = changes.find((c) => c.id === id);
  if (!target) return changes;

  if (target.kind === 'style') {
    if (target.beforeInline) {
      target.element.style.setProperty(target.property, target.beforeInline);
    } else {
      target.element.style.removeProperty(target.property);
    }
  } else if (target.kind === 'copy') {
    if (target.isHtml) {
      setElementHtml(target.element, target.before);
    } else {
      setElementCopy(target.element, target.before);
    }
  } else if (target.kind === 'token') {
    const root = document.documentElement;
    if (target.beforeInline) {
      root.style.setProperty(target.tokenName, target.beforeInline);
    } else {
      root.style.removeProperty(target.tokenName);
    }
  }

  return changes.filter((c) => c.id !== id);
}

/** Desfaz todas as alterações na ordem inversa. */
export function revertAllChanges(changes: ChangeRecord[]): ChangeRecord[] {
  let current = changes;
  for (let i = changes.length - 1; i >= 0; i--) {
    current = revertChange(current, changes[i].id);
  }
  return [];
}
