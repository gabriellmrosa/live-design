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
  applyStyleChange,
  applyTokenChange,
  revertAllChanges,
  revertChange,
} from '../lib/change-ledger';
import {
  discoverRootCssVariables,
  getElementCopy,
  isEditableTextElement,
  isOwnElement,
  readComputedSnapshot,
  resolveSmartSelectionTarget,
} from '../lib/dom-utils';
import { PageOverlay } from '../lib/page-overlay';
import type {
  ChangeRecord,
  ComputedSnapshot,
  InspectorTab,
  RootToken,
} from '../lib/types';
import { ChangesTab } from './ChangesTab';
import { DesignTab } from './DesignTab';
import { PublishModal } from './PublishModal';
import { SegmentedTabs, Switch } from './primitives';
import { TokensTab } from './TokensTab';

export function FloatingInspector({
  onRequestClose,
}: {
  onRequestClose: () => void;
}) {
  const [minimized, setMinimized] = useState(false);
  const [inspecting, setInspecting] = useState(true);
  const [tab, setTab] = useState<InspectorTab>('design');
  const [selectedEl, setSelectedEl] = useState<HTMLElement | null>(null);
  const [snapshot, setSnapshot] = useState<ComputedSnapshot | null>(null);
  const [tokens, setTokens] = useState<RootToken[]>(() => discoverRootCssVariables());
  const [changes, setChanges] = useState<ChangeRecord[]>([]);
  const [publishOpen, setPublishOpen] = useState(false);

  // Posição flutuante do painel (canto superior direito por padrão)
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: Math.max(16, window.innerWidth - 304),
    y: 16,
  }));

  const overlayRef = useRef<PageOverlay | null>(null);
  const inlineEditingRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{ offsetX: number; offsetY: number } | null>(null);

  // Inicializa o overlay na página e mantém sincronizado com scroll/resize
  useEffect(() => {
    const overlay = new PageOverlay();
    overlayRef.current = overlay;

    const handleViewportChange = () => overlay.refresh();
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
      overlay.destroy();
      overlayRef.current = null;
    };
  }, []);

  // Esconde overlay quando minimizado ou modal aberto
  useEffect(() => {
    overlayRef.current?.setVisible(!minimized && !publishOpen);
  }, [minimized, publishOpen]);

  // Atualiza snapshot e seleção no overlay
  const selectElement = useCallback((el: HTMLElement | null) => {
    setSelectedEl(el);
    overlayRef.current?.setSelected(el);
    setSnapshot(el ? readComputedSnapshot(el) : null);
    if (el) setTab('design');
  }, []);

  // Listeners globais do DOM Inspector (hover, clique para selecionar, duplo clique para copy inline)
  useEffect(() => {
    if (minimized || publishOpen || !inspecting) {
      overlayRef.current?.setHovered(null);
      return;
    }

    const onMouseMove = (e: MouseEvent) => {
      if (inlineEditingRef.current) return;
      if (isOwnElement(e.target)) {
        overlayRef.current?.setHovered(null);
        return;
      }
      if (e.target instanceof HTMLElement) {
        const target = resolveSmartSelectionTarget(
          e.target,
          e.altKey || e.metaKey || e.ctrlKey,
        );
        overlayRef.current?.setHovered(target);
      }
    };

    const onClick = (e: MouseEvent) => {
      if (isOwnElement(e.target)) return;
      if (inlineEditingRef.current && e.target === inlineEditingRef.current) return;
      if (!(e.target instanceof HTMLElement)) return;

      e.preventDefault();
      e.stopPropagation();
      const target = resolveSmartSelectionTarget(
        e.target,
        e.altKey || e.metaKey || e.ctrlKey,
      );
      selectElement(target);
    };

    const onDblClick = (e: MouseEvent) => {
      if (isOwnElement(e.target)) return;
      if (!(e.target instanceof HTMLElement)) return;
      if (!isEditableTextElement(e.target)) return;

      e.preventDefault();
      e.stopPropagation();

      const target = e.target;
      selectElement(target);

      // Ativa edição de copy inline direto na página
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
        const nextText = getElementCopy(target);
        setChanges((prev) => applyCopyChange(prev, target, nextText));
        setSnapshot(readComputedSnapshot(target));
        overlayRef.current?.refresh();
        target.removeEventListener('blur', finishEditing);
        target.removeEventListener('keydown', onInlineKey);
      };

      const onInlineKey = (ke: KeyboardEvent) => {
        ke.stopPropagation();
        if (ke.key === 'Escape' || (ke.key === 'Enter' && !ke.shiftKey)) {
          ke.preventDefault();
          target.blur();
        }
      };

      target.addEventListener('blur', finishEditing);
      target.addEventListener('keydown', onInlineKey);
    };

    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [inspecting, minimized, publishOpen, selectElement]);

  // Escuta mensagem do service worker (ícone da extensão ou Alt+D) para minimizar/expandir
  useEffect(() => {
    const onMessage = (message: { type?: string }) => {
      if (message?.type === 'LIVEDESIGN_TOGGLE') {
        setMinimized((prev) => !prev);
      }
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, []);

  // Arrastar o painel pelo header
  const handleHeaderDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragRef.current = {
      offsetX: e.clientX - pos.x,
      offsetY: e.clientY - pos.y,
    };

    const onMove = (me: PointerEvent) => {
      if (!dragRef.current) return;
      const nextX = Math.max(8, Math.min(window.innerWidth - 296, me.clientX - dragRef.current.offsetX));
      const nextY = Math.max(8, Math.min(window.innerHeight - 80, me.clientY - dragRef.current.offsetY));
      setPos({ x: nextX, y: nextY });
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Handlers de edição que atualizam DOM + Change Ledger + Snapshot + Overlay
  const handleStyleChange = useCallback(
    (property: string, value: string) => {
      if (!selectedEl) return;
      setChanges((prev) => applyStyleChange(prev, selectedEl, property, value));
      setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleCopyChange = useCallback(
    (nextText: string, isHtml = false) => {
      if (!selectedEl) return;
      setChanges((prev) => applyCopyChange(prev, selectedEl, nextText, isHtml));
      setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleTokenChange = useCallback(
    (tokenName: string, nextValue: string) => {
      setChanges((prev) => applyTokenChange(prev, tokenName, nextValue));
      setTokens(discoverRootCssVariables());
      if (selectedEl) setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleRevert = useCallback(
    (id: string) => {
      setChanges((prev) => revertChange(prev, id));
      setTokens(discoverRootCssVariables());
      if (selectedEl) setSnapshot(readComputedSnapshot(selectedEl));
      overlayRef.current?.refresh();
    },
    [selectedEl],
  );

  const handleResetAll = useCallback(() => {
    setChanges((prev) => revertAllChanges(prev));
    setTokens(discoverRootCssVariables());
    if (selectedEl) setSnapshot(readComputedSnapshot(selectedEl));
    overlayRef.current?.refresh();
  }, [selectedEl]);

  if (minimized) {
    return (
      <div className="ld-root">
        <button
          type="button"
          className="ld-pill"
          style={{ top: 16, right: 16 }}
          aria-label="Expand LiveDesign"
          title="Expand LiveDesign (Alt+D)"
          onClick={() => setMinimized(false)}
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
    <div className="ld-root">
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
              onClick={() => setMinimized(true)}
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="ld-icon-btn is-quiet"
              aria-label="Close LiveDesign"
              title="Close"
              onClick={onRequestClose}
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
              onSelectElement={selectElement}
              onStyleChange={handleStyleChange}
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
