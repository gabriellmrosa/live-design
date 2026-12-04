import {
  captureDomSnapshot,
  extractElementContext,
  getCleanPageUrl,
  getElementCopy,
  getElementHtml,
  OVERLAY_HOST_ID,
  resolveAnyColorToRgba,
  restoreDomSnapshot,
  ROOT_HOST_ID,
  setElementCopy,
  setElementHtml,
} from './dom-utils';
import type {
  ChangeRecord,
  CopyChangeRecord,
  DomNodeSnapshot,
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

/** Aplica múltiplas propriedades de estilo lendo todos os valores computados ANTES da primeira mutação. */
export function applyMultiStyleChanges(
  changes: ChangeRecord[],
  el: HTMLElement,
  entries: Array<{ property: string; value: string }>,
): ChangeRecord[] {
  const cs = window.getComputedStyle(el);
  const preComputed = new Map<string, string>();
  for (const { property } of entries) {
    preComputed.set(property, cs.getPropertyValue(property).trim());
  }

  let next = changes;
  for (const { property, value } of entries) {
    next = applyStyleChange(next, el, property, value, preComputed.get(property));
  }
  return next;
}

/** Aplica uma mudança de estilo inline no elemento e retorna a lista atualizada de mudanças. */
export function applyStyleChange(
  changes: ChangeRecord[],
  el: HTMLElement,
  property: string,
  nextValue: string,
  preReadBeforeComputed?: string,
): ChangeRecord[] {
  const elId = getElementSessionId(el);
  const recordId = `style:${elId}:${property}`;
  const existing = changes.find((c): c is StyleChangeRecord => c.id === recordId);

  const beforeComputed =
    existing?.beforeComputed ??
    preReadBeforeComputed ??
    window.getComputedStyle(el).getPropertyValue(property).trim();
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
 * Retorna o innerHTML limpo de um elemento, removendo o painel da extensão e desfazendo
 * estilos/remoções temporários do LiveDesign em descendentes para o patch sair fiel.
 */
export function getCleanOriginalHtml(el: HTMLElement, changes: ChangeRecord[]): string {
  const clone = el.cloneNode(true) as HTMLElement;

  const findCloneNode = (targetDescendant: HTMLElement): HTMLElement | null => {
    const path: number[] = [];
    let cur: Node | null = targetDescendant;
    while (cur && cur !== el) {
      const parent: Node | null = cur.parentNode;
      if (!parent) return null;
      path.unshift(Array.from(parent.childNodes).indexOf(cur as ChildNode));
      cur = parent;
    }
    if (cur !== el) return null;
    let mapped: Node = clone;
    for (const idx of path) {
      mapped = mapped.childNodes[idx];
      if (!mapped) return null;
    }
    return mapped instanceof HTMLElement ? mapped : null;
  };

  for (const c of changes) {
    if (c.kind === 'style' && c.element !== el && el.contains(c.element)) {
      const clonedDesc = findCloneNode(c.element);
      if (clonedDesc) {
        if (c.beforeInline) {
          clonedDesc.style.setProperty(c.property, c.beforeInline, c.beforeInlinePriority);
        } else {
          clonedDesc.style.removeProperty(c.property);
        }
        if (!clonedDesc.getAttribute('style')?.trim()) {
          clonedDesc.removeAttribute('style');
        }
      }
    } else if (c.kind === 'remove' && c.element !== el && el.contains(c.element)) {
      const clonedDesc = findCloneNode(c.element);
      if (clonedDesc) {
        if (c.beforeDisplay) {
          clonedDesc.style.setProperty('display', c.beforeDisplay, c.beforeDisplayPriority);
        } else {
          clonedDesc.style.removeProperty('display');
        }
        if (!clonedDesc.getAttribute('style')?.trim()) {
          clonedDesc.removeAttribute('style');
        }
      }
    }
  }

  clone.querySelectorAll(`#${ROOT_HOST_ID}, #${OVERLAY_HOST_ID}`).forEach((n) => n.remove());
  return clone.innerHTML;
}

/**
 * Aplica uma mudança de copy (texto puro ou HTML com patch cirúrgico) no elemento e retorna o ledger atualizado.
 * Guarda snapshots dos nós DOM reais para desfazer sem recriar nós (100% React-safe).
 */
export function applyCopyChange(
  changes: ChangeRecord[],
  el: HTMLElement,
  nextValue: string,
  isHtml = false,
  explicitBeforeHtml?: string,
  explicitBeforeSnapshot?: DomNodeSnapshot[],
): ChangeRecord[] {
  const elId = getElementSessionId(el);
  const recordId = `copy:${elId}`;
  const existing = changes.find((c): c is CopyChangeRecord => c.id === recordId);

  const beforeHtml = existing?.beforeHtml ?? explicitBeforeHtml ?? getCleanOriginalHtml(el, changes);
  const beforeDomSnapshot: DomNodeSnapshot[] =
    existing?.beforeDomSnapshot ?? explicitBeforeSnapshot ?? captureDomSnapshot(el);
  const before = existing?.before ?? (isHtml ? beforeHtml : getElementCopy(el));
  const effectiveIsHtml = existing?.isHtml ?? isHtml;

  // Quando veio de edição inline (explicitBeforeHtml), o DOM já foi atualizado.
  if (explicitBeforeHtml === undefined) {
    if (isHtml) {
      setElementHtml(el, nextValue);
    } else {
      setElementCopy(el, nextValue);
    }
  }

  const revertedToOriginal = isHtml
    ? nextValue === beforeHtml
    : nextValue === before;

  if (revertedToOriginal) {
    restoreDomSnapshot(el, beforeDomSnapshot);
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
    beforeDomSnapshot,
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
  wasOpenDialog = false,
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
    wasOpenDialog: existing?.wasOpenDialog ?? wasOpenDialog,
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
    const el = resolveElementForRevert(target.element, target.context.selector, target.pageUrl);
    if (el) {
      // Restaura as MESMAS instâncias de nós DOM originais (100% React-safe, sem innerHTML).
      if (target.beforeDomSnapshot && target.beforeDomSnapshot.length > 0) {
        restoreDomSnapshot(el, target.beforeDomSnapshot);
      } else if (getElementHtml(el) !== target.beforeHtml) {
        setElementHtml(el, target.beforeHtml);
      }
    }
  } else if (target.kind === 'remove') {
    const el = resolveElementForRevert(target.element, target.context.selector, target.pageUrl);
    if (el) {
      if (target.beforeDisplay) {
        el.style.setProperty('display', target.beforeDisplay, target.beforeDisplayPriority);
      } else {
        el.style.removeProperty('display');
      }
      // Se o elemento removido era um <dialog open>, reabre ao desfazer.
      if (target.wasOpenDialog && el instanceof HTMLDialogElement && !el.open) {
        try {
          el.showModal();
        } catch {
          el.show();
        }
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
