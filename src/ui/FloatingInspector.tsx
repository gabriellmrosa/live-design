import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Frame,
  Minus,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import {
  applyCopyChange,
  applyMultiStyleChanges,
  applyRemoveChange,
  applyStyleChange,
  applyTokenChange,
  getCleanOriginalHtml,
  revertAllChanges,
  revertChange,
} from '../lib/change-ledger';
import {
  captureDomSnapshot,
  discoverRootCssVariables,
  getElementCopy,
  hasDisconnectedSnapshotNode,
  isEditableTextElement,
  isOwnElement,
  readComputedSnapshot,
  resolveHtmlElement,
  resolveSmartSelectionTarget,
  restoreDomSnapshot,
  ROOT_HOST_ID,
} from '../lib/dom-utils';
import { PageOverlay } from '../lib/page-overlay';
import type {
  ChangeRecord,
  ComputedSnapshot,
  InspectorTab,
  RootToken,
  StyleChangeRecord,
} from '../lib/types';
import { ChangesTab } from './ChangesTab';
import { DesignTab } from './DesignTab';
import { PublishModal } from './PublishModal';
import { SegmentedTabs, Switch } from './primitives';
import { TokensTab } from './TokensTab';

const PANEL_WIDTH = 296;
const PANEL_MARGIN = 8;

function clampPanelPos(pos: { x: number; y: number }): { x: number; y: number } {
  const maxX = Math.max(PANEL_MARGIN, window.innerWidth - PANEL_WIDTH - PANEL_MARGIN);
  const maxY = Math.max(PANEL_MARGIN, window.innerHeight - 96);
  return {
    x: Math.max(PANEL_MARGIN, Math.min(maxX, pos.x)),
    y: Math.max(PANEL_MARGIN, Math.min(maxY, pos.y)),
  };
}

export function FloatingInspector() {
  // Um único estado de visibilidade evita dessincronia: fechar no ✕ oculta preservando o Change Ledger.
  const [panelMode, setPanelMode] = useState<'open' | 'minimized' | 'hidden'>('open');
  const [inspecting, setInspecting] = useState(true);
  const [tab, setTab] = useState<InspectorTab>('design');
  const [selectedEl, setSelectedEl] = useState<HTMLElement | null>(null);
  const [snapshot, setSnapshot] = useState<ComputedSnapshot | null>(null);
  const [tokens, setTokens] = useState<RootToken[]>(() => discoverRootCssVariables());
  const [changes, setChanges] = useState<ChangeRecord[]>([]);
  const [publishOpen, setPublishOpen] = useState(false);

  // Posição flutuante do painel (canto superior direito por padrão)
  const [pos, setPos] = useState<{ x: number; y: number }>(() =>
    clampPanelPos({
      x: Math.max(16, window.innerWidth - (PANEL_WIDTH + 16)),
      y: 16,
    }),
  );

  const overlayRef = useRef<PageOverlay | null>(null);
  const inlineEditingRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{ offsetX: number; offsetY: number } | null>(null);
  // Espelho síncrono do Change Ledger para mutar o DOM ANTES de reler o snapshot.
  const changesRef = useRef<ChangeRecord[]>([]);
  changesRef.current = changes;

  // Inicializa o overlay na página e mantém sincronizado + painel sempre dentro da janela.
  useEffect(() => {
    const overlay = new PageOverlay();
    overlayRef.current = overlay;

    const handleScroll = () => overlay.refresh();
    const handleResize = () => {
      overlay.refresh();
      setPos((prev) => clampPanelPos(prev));
    };

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      overlay.destroy();
      overlayRef.current = null;
    };
  }, []);

  // Esconde overlay quando oculto, minimizado ou modal aberto.
  useEffect(() => {
    overlayRef.current?.setVisible(panelMode === 'open' && !publishOpen);
  }, [panelMode, publishOpen]);

  // Atualiza snapshot e seleção no overlay.
  const selectElement = useCallback((el: HTMLElement | null) => {
    setSelectedEl(el);
    overlayRef.current?.setSelected(el);
    setSnapshot(el ? readComputedSnapshot(el) : null);
    if (el) setTab('design');
  }, []);

  // Listeners globais do DOM Inspector (hover, clique para selecionar, duplo clique para copy inline).
  useEffect(() => {
    if (panelMode !== 'open' || publishOpen || !inspecting) {
      overlayRef.current?.setHovered(null);
      return;
    }

    const onMouseMove = (e: MouseEvent) => {
      if (inlineEditingRef.current) return;
      if (isOwnElement(e.target)) {
        overlayRef.current?.setHovered(null);
        return;
      }
      const htmlEl = resolveHtmlElement(e.target);
      if (htmlEl) {
        const target = resolveSmartSelectionTarget(
          htmlEl,
          e.altKey || e.metaKey || e.ctrlKey,
        );
        overlayRef.current?.setHovered(target);
      }
    };

    const onClick = (e: MouseEvent) => {
      if (isOwnElement(e.target)) return;
      if (
        inlineEditingRef.current &&
        e.target instanceof Node &&
        inlineEditingRef.current.contains(e.target)
      ) {
        return;
      }

      // Sempre bloqueia navegação/ação da página mesmo quando o clique cai num <svg>/<path> dentro de <a>.
      e.preventDefault();
      e.stopPropagation();

      const htmlEl = resolveHtmlElement(e.target);
      if (!htmlEl) return;

      const target = resolveSmartSelectionTarget(
        htmlEl,
        e.altKey || e.metaKey || e.ctrlKey,
      );
      selectElement(target);
    };

    const onDblClick = (e: MouseEvent) => {
      // Ignora segundo duplo clique enquanto já existe edição inline ativa.
      if (inlineEditingRef.current) return;
      if (isOwnElement(e.target)) return;
      const htmlEl = resolveHtmlElement(e.target);
      if (!htmlEl) return;

      const target = resolveSmartSelectionTarget(
        htmlEl,
        e.altKey || e.metaKey || e.ctrlKey,
      );
      if (!isEditableTextElement(target)) return;

      e.preventDefault();
      e.stopPropagation();

      selectElement(target);

      // Captura os nós reais e o HTML limpo ANTES de editar (100% React-safe e sem estilos temporários).
      const beforeSnapshot = captureDomSnapshot(target);
      const beforeHtml = getCleanOriginalHtml(target, changesRef.current);
      let cancelled = false;
      inlineEditingRef.current = target;
      const prevEditable = target.getAttribute('contenteditable');
      target.setAttribute('contenteditable', 'true');
      target.focus();

      const finishEditing = () => {
        if (inlineEditingRef.current !== target) return;
        inlineEditingRef.current = null;
        if (prevEditable === null) {
          target.removeAttribute('contenteditable');
        } else {
          target.setAttribute('contenteditable', prevEditable);
        }

        const afterHtml = getCleanOriginalHtml(target, changesRef.current);
        if (cancelled) {
          // Restaura os mesmos nós DOM originais sem usar innerHTML (evita crash em páginas React).
          if (afterHtml !== beforeHtml || hasDisconnectedSnapshotNode(beforeSnapshot)) {
            restoreDomSnapshot(target, beforeSnapshot);
          }
        } else if (afterHtml !== beforeHtml) {
          if (hasDisconnectedSnapshotNode(beforeSnapshot)) {
            // Se o contenteditable apagou nós filhos (ex.: Ctrl+A + digitar em título React com <b>),
            // reconecta os nós originais e delega ao applyCopyChange aplicar in-place preservando o React Fiber.
            const nextPlainText = getElementCopy(target);
            restoreDomSnapshot(target, beforeSnapshot);
            const next = applyCopyChange(
              changesRef.current,
              target,
              nextPlainText,
              false,
              undefined,
              beforeSnapshot,
            );
            changesRef.current = next;
            setChanges(next);
          } else {
            const next = applyCopyChange(
              changesRef.current,
              target,
              afterHtml,
              true,
              beforeHtml,
              beforeSnapshot,
            );
            changesRef.current = next;
            setChanges(next);
          }
        }
        setSnapshot(readComputedSnapshot(target));
        overlayRef.current?.refresh();
        target.removeEventListener('blur', finishEditing);
        target.removeEventListener('keydown', onInlineKey);
      };

      const onInlineKey = (ke: KeyboardEvent) => {
        ke.stopPropagation();
        if (ke.key === 'Escape') {
          ke.preventDefault();
          cancelled = true;
          target.blur();
        } else if (ke.key === 'Enter' && !ke.shiftKey) {
          ke.preventDefault();
          target.blur();
        }
      };

      target.addEventListener('blur', finishEditing);
      target.addEventListener('keydown', onInlineKey);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Esc dentro de um campo do próprio painel cancela o campo, não pausa a inspeção.
      if (isOwnElement(e.target)) return;
      if (e.key === 'Escape' && !inlineEditingRef.current) {
        setInspecting(false);
      }
    };

    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('dblclick', onDblClick, true);
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('mousemove', onMouseMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('dblclick', onDblClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [panelMode, inspecting, publishOpen, selectElement]);

  // Escuta mensagem do service worker (ícone da extensão ou Alt+D).
  useEffect(() => {
    const onMessage = (message: { type?: string }) => {
      if (message?.type !== 'LIVEDESIGN_TOGGLE') return;
      setPos((prev) => clampPanelPos(prev));
      setPanelMode((prev) => (prev === 'open' ? 'minimized' : 'open'));
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, []);

  // Arrastar o painel pelo header.
  const handleHeaderDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragRef.current = {
      offsetX: e.clientX - pos.x,
      offsetY: e.clientY - pos.y,
    };

    const onMove = (me: PointerEvent) => {
      if (!dragRef.current) return;
      setPos(
        clampPanelPos({
          x: me.clientX - dragRef.current.offsetX,
          y: me.clientY - dragRef.current.offsetY,
        }),
      );
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleRemoveElement = useCallback(() => {
    if (!selectedEl || selectedEl === document.body || selectedEl === document.documentElement) {
      return;
    }

    // Se o elemento removido é (ou contém) um <dialog open> onde o painel está montado,
    // devolve o painel para o documentElement e fecha o modal antes de esconder.
    const ownHost = document.getElementById(ROOT_HOST_ID);
    if (ownHost && selectedEl.contains(ownHost)) {
      document.documentElement.appendChild(ownHost);
      try {
        if (typeof ownHost.showPopover === 'function') ownHost.showPopover();
      } catch {
        // Ignora se popover não estiver disponível
      }
    }
    const wasOpenDialog = selectedEl instanceof HTMLDialogElement && selectedEl.open;
    if (wasOpenDialog) {
      selectedEl.close();
    } else {
      selectedEl.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
    }

    const next = applyRemoveChange(changesRef.current, selectedEl, wasOpenDialog);
    changesRef.current = next;
    setChanges(next);
    setSelectedEl(null);
    setSnapshot(null);
    overlayRef.current?.setSelected(null);
    overlayRef.current?.refresh();
  }, [selectedEl]);

  // Atalho Delete / Backspace remove o elemento selecionado apenas com inspeção ativa
  // e checando composedPath() para nunca disparar dentro de inputs ou Web Components.
  useEffect(() => {
    if (panelMode !== 'open' || publishOpen || !selectedEl || !inspecting) return;

    const onDeleteKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (inlineEditingRef.current) return;

      const path = e.composedPath();
      for (const node of path) {
        if (isOwnElement(node)) return;
        if (node instanceof HTMLElement) {
          if (
            node.tagName === 'INPUT' ||
            node.tagName === 'TEXTAREA' ||
            node.tagName === 'SELECT' ||
            node.isContentEditable
          ) {
            return;
          }
        }
      }

      e.preventDefault();
      e.stopPropagation();
      handleRemoveElement();
    };

    document.addEventListener('keydown', onDeleteKey, true);
    return () => document.removeEventListener('keydown', onDeleteKey, true);
  }, [panelMode, publishOpen, selectedEl, inspecting, handleRemoveElement]);

  // Handlers de edição: mutam o DOM sincronamente ANTES de reler o snapshot para a UI refletir na hora.
  const handleStyleChange = useCallback(
    (property: string, value: string) => {
      if (!selectedEl) return;
      const next = applyStyleChange(changesRef.current, selectedEl, property, value);
      changesRef.current = next;
      setChanges(next);
      setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleMultiStyleChange = useCallback(
    (entries: Array<{ property: string; value: string }>) => {
      if (!selectedEl) return;
      const next = applyMultiStyleChanges(changesRef.current, selectedEl, entries);
      changesRef.current = next;
      setChanges(next);
      setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleCopyChange = useCallback(
    (nextText: string, isHtml = false) => {
      if (!selectedEl) return;
      const next = applyCopyChange(changesRef.current, selectedEl, nextText, isHtml);
      changesRef.current = next;
      setChanges(next);
      setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleTokenChange = useCallback(
    (tokenName: string, nextValue: string) => {
      const next = applyTokenChange(changesRef.current, tokenName, nextValue);
      changesRef.current = next;
      setChanges(next);
      setTokens(discoverRootCssVariables());
      if (selectedEl) setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleRevertStyleProperty = useCallback(
    (property: string) => {
      if (!selectedEl) return;
      const match = changesRef.current.find(
        (c): c is StyleChangeRecord =>
          c.kind === 'style' && c.element === selectedEl && c.property === property,
      );
      if (!match) return;
      const next = revertChange(changesRef.current, match.id);
      changesRef.current = next;
      setChanges(next);
      setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleRevert = useCallback(
    (id: string) => {
      const next = revertChange(changesRef.current, id);
      changesRef.current = next;
      setChanges(next);
      setTokens(discoverRootCssVariables());
      if (selectedEl && selectedEl.isConnected) {
        setSnapshot(readComputedSnapshot(selectedEl));
      } else {
        setSelectedEl(null);
        setSnapshot(null);
      }
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleResetAll = useCallback(() => {
    const next = revertAllChanges(changesRef.current);
    changesRef.current = next;
    setChanges(next);
    setTokens(discoverRootCssVariables());
    if (selectedEl && selectedEl.isConnected) {
      setSnapshot(readComputedSnapshot(selectedEl));
    } else {
      setSelectedEl(null);
      setSnapshot(null);
    }
    overlayRef.current?.refresh();
  }, [selectedEl]);

  // Isola eventos de teclado dentro do painel para nunca disparar atalhos do site atrás.
  const stopKeyboardLeak = (e: React.KeyboardEvent) => {
    e.stopPropagation();
  };

  if (panelMode === 'hidden') {
    return null;
  }

  if (panelMode === 'minimized') {
    return (
      <div
        className="ld-root"
        onKeyDown={stopKeyboardLeak}
        onKeyUp={stopKeyboardLeak}
      >
        <button
          type="button"
          className="ld-pill"
          style={{ top: 16, right: 16 }}
          aria-label="Expand LiveDesign"
          title="Expand LiveDesign (Alt+D)"
          onClick={() => {
            setPos((prev) => clampPanelPos(prev));
            setPanelMode('open');
          }}
        >
          <span className="ld-pill-dot" />
          <span>LiveDesign</span>
          {changes.length > 0 && (
            <span className="ld-pill-count">{changes.length}</span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className="ld-root"
      onKeyDown={stopKeyboardLeak}
      onKeyUp={stopKeyboardLeak}
    >
      <aside
        className="ld-panel"
        style={{ left: pos.x, top: pos.y }}
        aria-label="LiveDesign Inspector"
      >
        {/* Header arrastável */}
        <header className="ld-header" onPointerDown={handleHeaderDragStart}>
          <div className="ld-brand">
            <Frame size={14} />
            <span>LiveDesign</span>
          </div>

          <div className="ld-header-actions">
            <Crosshair
              size={13}
              style={{
                color: inspecting ? 'var(--accent)' : 'var(--sidebar-muted)',
                marginRight: 4,
              }}
            />
            <Switch
              checked={inspecting}
              onChange={setInspecting}
              ariaLabel="Toggle element inspect mode"
              title={inspecting ? 'Inspect mode on (Esc to pause)' : 'Inspect mode paused'}
            />
            <button
              type="button"
              className="ld-icon-btn is-quiet"
              aria-label="Minimize panel"
              title="Minimize (Alt+D)"
              style={{ marginLeft: 4 }}
              onClick={() => setPanelMode('minimized')}
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="ld-icon-btn is-quiet"
              aria-label="Hide LiveDesign"
              title="Hide (Alt+D to reopen with edits intact)"
              onClick={() => setPanelMode('hidden')}
            >
              <X size={14} />
            </button>
          </div>
        </header>

        {/* Abas principais (SegmentedTabs) */}
        <div className="ld-tabs-wrap">
          <SegmentedTabs
            ariaLabel="Inspector sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'design', label: 'Design' },
              { value: 'tokens', label: 'Tokens' },
              { value: 'changes', label: 'Changes', badge: changes.length },
            ]}
          />
        </div>

        {/* Conteúdo rolável */}
        <div className="ld-body">
          {tab === 'design' && (
            <DesignTab
              selectedEl={selectedEl}
              snapshot={snapshot}
              elementStyleChanges={changes.filter(
                (c): c is StyleChangeRecord => c.kind === 'style' && c.element === selectedEl,
              )}
              onSelectElement={selectElement}
              onRemoveElement={handleRemoveElement}
              onStyleChange={handleStyleChange}
              onMultiStyleChange={handleMultiStyleChange}
              onRevertStyleProperty={handleRevertStyleProperty}
              onCopyChange={handleCopyChange}
            />
          )}
          {tab === 'tokens' && (
            <TokensTab tokens={tokens} onTokenChange={handleTokenChange} />
          )}
          {tab === 'changes' && (
            <ChangesTab
              changes={changes}
              onRevert={handleRevert}
              onSelectElement={selectElement}
            />
          )}
        </div>

        {/* Rodapé com ação secundária (Reset) e CTA principal único (Publish) */}
        <footer className="ld-footer">
          <button
            type="button"
            className="ld-btn ld-btn-danger"
            disabled={changes.length === 0}
            title="Revert all changes"
            onClick={handleResetAll}
          >
            <RotateCcw size={13} />
            Reset
          </button>
          <button
            type="button"
            className="ld-cta"
            disabled={changes.length === 0}
            onClick={() => setPublishOpen(true)}
          >
            <Upload size={13} />
            Publish{changes.length > 0 ? ` (${changes.length})` : ''}
          </button>
        </footer>
      </aside>

      {publishOpen && (
        <PublishModal
          changes={changes}
          onClose={() => setPublishOpen(false)}
        />
      )}
    </div>
  );
}
