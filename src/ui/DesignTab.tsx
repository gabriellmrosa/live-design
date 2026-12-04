import React from 'react';
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignLeft,
  AlignRight,
  MousePointer2,
  Trash2,
} from 'lucide-react';
import {
  getBreadcrumbChain,
  getElementCopy,
  getElementHtml,
  getShortLabel,
  hasInlineRichChildren,
  isEditableTextElement,
  parseNumericCss,
} from '../lib/dom-utils';
import type { BoxAlign, ComputedSnapshot } from '../lib/types';
import { ColorField, NumberField, SegmentedTabs } from './primitives';

const WEIGHT_OPTIONS = [
  { value: '100', label: 'Thin' },
  { value: '200', label: 'Extralight' },
  { value: '300', label: 'Light' },
  { value: '400', label: 'Regular' },
  { value: '500', label: 'Medium' },
  { value: '600', label: 'Semibold' },
  { value: '700', label: 'Bold' },
  { value: '800', label: 'Extrabold' },
  { value: '900', label: 'Black' },
];

export function DesignTab({
  selectedEl,
  snapshot,
  onSelectElement,
  onRemoveElement,
  onStyleChange,
  onMultiStyleChange,
  onCopyChange,
}: {
  selectedEl: HTMLElement | null;
  snapshot: ComputedSnapshot | null;
  onSelectElement: (el: HTMLElement) => void;
  onRemoveElement: () => void;
  onStyleChange: (property: string, value: string) => void;
  onMultiStyleChange: (entries: Array<{ property: string; value: string }>) => void;
  onCopyChange: (nextText: string, isHtml?: boolean) => void;
}) {
  if (!selectedEl || !snapshot) {
    return (
      <div className="ld-empty">
        <MousePointer2 size={20} />
        <div className="ld-empty-title">Click any element</div>
        <div className="ld-empty-hint">
          Double-click text on the page to edit copy inline.
        </div>
      </div>
    );
  }

  const breadcrumbs = getBreadcrumbChain(selectedEl, 4);
  const canEditCopy = isEditableTextElement(selectedEl);
  const hasRichChildren = canEditCopy && hasInlineRichChildren(selectedEl);
  const currentCopy = canEditCopy ? getElementCopy(selectedEl) : '';
  const currentHtml = canEditCopy ? getElementHtml(selectedEl) : '';

  const alignVal = (
    snapshot.textAlign === 'center'
      ? 'center'
      : snapshot.textAlign === 'right' || snapshot.textAlign === 'end'
        ? 'right'
        : 'left'
  ) as 'left' | 'center' | 'right';

  const isFlexOrGrid =
    snapshot.display.includes('flex') || snapshot.display.includes('grid');

  const alignBoxControl = (
    <div>
      <span className="ld-field-label">Align Box</span>
      <SegmentedTabs<BoxAlign>
        ariaLabel="Horizontal box alignment"
        value={snapshot.boxAlign}
        disabled={!snapshot.canAlignBox}
        onChange={(next) => {
          // Escolhe a propriedade CSS idiomática conforme o layout do container pai.
          if (snapshot.parentLayout === 'flex-col') {
            const map: Record<BoxAlign, string> = {
              left: 'flex-start',
              center: 'center',
              right: 'flex-end',
            };
            const cs = window.getComputedStyle(selectedEl);
            const ml = parseFloat(cs.marginLeft) || 0;
            const mr = parseFloat(cs.marginRight) || 0;
            const hasClassOrInlineAutoMargin =
              selectedEl.style.marginLeft === 'auto' ||
              selectedEl.style.marginRight === 'auto' ||
              (ml > 4 && mr > 4 && Math.abs(ml - mr) <= 4);

            const entries: Array<{ property: string; value: string }> = [];
            if (hasClassOrInlineAutoMargin) {
              entries.push({ property: 'margin-left', value: '0px' });
              entries.push({ property: 'margin-right', value: '0px' });
            }
            entries.push({ property: 'align-self', value: map[next] });
            onMultiStyleChange(entries);
          } else if (snapshot.parentLayout === 'grid') {
            const map: Record<BoxAlign, string> = {
              left: 'start',
              center: 'center',
              right: 'end',
            };
            onStyleChange('justify-self', map[next]);
          } else {
            // Lê margin-left e margin-right antes de alterar o primeiro.
            if (next === 'center') {
              onMultiStyleChange([
                { property: 'margin-left', value: 'auto' },
                { property: 'margin-right', value: 'auto' },
              ]);
            } else if (next === 'right') {
              onMultiStyleChange([
                { property: 'margin-left', value: 'auto' },
                { property: 'margin-right', value: '0px' },
              ]);
            } else {
              onMultiStyleChange([
                { property: 'margin-left', value: '0px' },
                { property: 'margin-right', value: 'auto' },
              ]);
            }
          }
        }}
        options={[
          {
            value: 'left',
            label: <AlignHorizontalJustifyStart size={14} />,
            title: 'Align left in parent',
          },
          {
            value: 'center',
            label: <AlignHorizontalJustifyCenter size={14} />,
            title: 'Center in parent',
          },
          {
            value: 'right',
            label: <AlignHorizontalJustifyEnd size={14} />,
            title: 'Align right in parent',
          },
        ]}
      />
    </div>
  );

  return (
    <div>
      {/* Breadcrumbs + ação discreta de remover elemento */}
      <div className="ld-breadcrumbs" aria-label="Element hierarchy">
        <div className="ld-breadcrumbs-trail">
          {breadcrumbs.map((node, idx) => {
            const isCurrent = node === selectedEl;
            const isFlexOrGrid =
    snapshot.display.includes('flex') || snapshot.display.includes('grid');

  const alignBoxControl = (
    <div>
      <span className="ld-field-label">Align Box</span>
      <SegmentedTabs<BoxAlign>
        ariaLabel="Horizontal box alignment"
        value={snapshot.boxAlign}
        disabled={!snapshot.canAlignBox}
        onChange={(next) => {
          // Escolhe a propriedade CSS idiomática conforme o layout do container pai.
          if (snapshot.parentLayout === 'flex-col') {
            const map: Record<BoxAlign, string> = {
              left: 'flex-start',
              center: 'center',
              right: 'flex-end',
            };
            const cs = window.getComputedStyle(selectedEl);
            const ml = parseFloat(cs.marginLeft) || 0;
            const mr = parseFloat(cs.marginRight) || 0;
            const hasClassOrInlineAutoMargin =
              selectedEl.style.marginLeft === 'auto' ||
              selectedEl.style.marginRight === 'auto' ||
              (ml > 4 && mr > 4 && Math.abs(ml - mr) <= 4);

            const entries: Array<{ property: string; value: string }> = [];
            if (hasClassOrInlineAutoMargin) {
              entries.push({ property: 'margin-left', value: '0px' });
              entries.push({ property: 'margin-right', value: '0px' });
            }
            entries.push({ property: 'align-self', value: map[next] });
            onMultiStyleChange(entries);
          } else if (snapshot.parentLayout === 'grid') {
            const map: Record<BoxAlign, string> = {
              left: 'start',
              center: 'center',
              right: 'end',
            };
            onStyleChange('justify-self', map[next]);
          } else {
            // Lê margin-left e margin-right antes de alterar o primeiro.
            if (next === 'center') {
              onMultiStyleChange([
                { property: 'margin-left', value: 'auto' },
                { property: 'margin-right', value: 'auto' },
              ]);
            } else if (next === 'right') {
              onMultiStyleChange([
                { property: 'margin-left', value: 'auto' },
                { property: 'margin-right', value: '0px' },
              ]);
            } else {
              onMultiStyleChange([
                { property: 'margin-left', value: '0px' },
                { property: 'margin-right', value: 'auto' },
              ]);
            }
          }
        }}
        options={[
          {
            value: 'left',
            label: <AlignHorizontalJustifyStart size={14} />,
            title: 'Align left in parent',
          },
          {
            value: 'center',
            label: <AlignHorizontalJustifyCenter size={14} />,
            title: 'Center in parent',
          },
          {
            value: 'right',
            label: <AlignHorizontalJustifyEnd size={14} />,
            title: 'Align right in parent',
          },
        ]}
      />
    </div>
  );

  return (
              <React.Fragment key={`${getShortLabel(node)}-${idx}`}>
                {idx > 0 && <span className="ld-crumb-sep">›</span>}
                <button
                  type="button"
                  className={`ld-crumb${isCurrent ? ' is-current' : ''}`}
                  title={getShortLabel(node)}
                  onClick={() => onSelectElement(node)}
                >
                  {getShortLabel(node)}
                </button>
              </React.Fragment>
            );
          })}
        </div>
        {selectedEl !== document.body && selectedEl !== document.documentElement && (
          <button
            type="button"
            className="ld-icon-btn is-quiet is-danger"
            aria-label="Remove element"
            title="Remove element (Delete)"
            onClick={onRemoveElement}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      {/* Copy */}
      {canEditCopy && (
        <CopySection
          selectedEl={selectedEl}
          hasRichChildren={hasRichChildren}
          domCopy={currentCopy}
          domHtml={currentHtml}
          onCopyChange={onCopyChange}
        />
      )}

      {/* Typography */}
      <section className="ld-section">
        <div className="ld-section-head">
          <span className="ld-section-title">Typography</span>
        </div>

        <div className="ld-grid-2">
          <div>
            <span className="ld-field-label">Size</span>
            <NumberField
              prefix="T"
              ariaLabel="Font size"
              value={parseNumericCss(snapshot.fontSize)}
              min={6}
              onChange={(v) => onStyleChange('font-size', `${v}px`)}
            />
          </div>
          <div>
            <span className="ld-field-label">Weight</span>
            <select
              className="ld-select"
              aria-label="Font weight"
              value={
                WEIGHT_OPTIONS.some((o) => o.value === snapshot.fontWeight)
                  ? snapshot.fontWeight
                  : '400'
              }
              onChange={(e) => onStyleChange('font-weight', e.target.value)}
            >
              {WEIGHT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="ld-grid-2">
          <div>
            <span className="ld-field-label">Line</span>
            <NumberField
              prefix="↕"
              ariaLabel="Line height"
              value={parseNumericCss(snapshot.lineHeight)}
              fallbackValue={Math.round((parseNumericCss(snapshot.fontSize) ?? 16) * 1.4)}
              min={8}
              onChange={(v) => onStyleChange('line-height', `${v}px`)}
            />
          </div>
          <div>
            <span className="ld-field-label">Track</span>
            <NumberField
              prefix="↔"
              ariaLabel="Letter spacing"
              value={parseNumericCss(snapshot.letterSpacing) ?? 0}
              step={0.25}
              onChange={(v) => onStyleChange('letter-spacing', `${v}px`)}
            />
          </div>
        </div>

        <div className="ld-grid-2">
          <div>
            <span className="ld-field-label">Color</span>
            <ColorField
              ariaLabel="Text color"
              value={snapshot.color}
              onChange={(hex) => onStyleChange('color', hex)}
            />
          </div>
          <div>
            <span className="ld-field-label">Align</span>
            <SegmentedTabs
              ariaLabel="Text alignment"
              value={alignVal}
              onChange={(next) => onStyleChange('text-align', next)}
              options={[
                { value: 'left', label: <AlignLeft size={14} />, title: 'Left' },
                { value: 'center', label: <AlignCenter size={14} />, title: 'Center' },
                { value: 'right', label: <AlignRight size={14} />, title: 'Right' },
              ]}
            />
          </div>
        </div>
      </section>

      {/* Layout & Size */}
      <section className="ld-section">
        <div className="ld-section-head">
          <span className="ld-section-title">Layout</span>
        </div>

        <div className="ld-grid-2">
          <div>
            <span className="ld-field-label">Width</span>
            <NumberField
              prefix="W"
              ariaLabel="Width"
              value={parseNumericCss(snapshot.width)}
              fallbackValue={parseNumericCss(snapshot.width) ?? 200}
              min={0}
              onChange={(v) => {
                // Em content-box, o CSS width não inclui padding+border; desconta para a caixa
                // ficar exatamente na largura visual pedida pelo usuário.
                const cssWidth =
                  snapshot.boxSizing === 'content-box'
                    ? Math.max(0, Math.round((v - snapshot.horizontalExtras) * 100) / 100)
                    : v;
                onStyleChange('width', `${cssWidth}px`);
              }}
            />
          </div>
          <div>
            <span className="ld-field-label">Max Width</span>
            <NumberField
              prefix="Max"
              ariaLabel="Max width"
              value={parseNumericCss(snapshot.maxWidth)}
              fallbackValue={parseNumericCss(snapshot.width) ?? 320}
              min={0}
              placeholder="None"
              onChange={(v) => onStyleChange('max-width', `${v}px`)}
            />
          </div>
        </div>

        {isFlexOrGrid ? (
          <>
            <div className="ld-grid-2">
              <div>
                <span className="ld-field-label">Gap</span>
                <NumberField
                  prefix="G"
                  ariaLabel="Gap"
                  value={parseNumericCss(snapshot.gap) ?? 0}
                  min={0}
                  onChange={(v) => onStyleChange('gap', `${v}px`)}
                />
              </div>
              <div>
                <span className="ld-field-label">Radius</span>
                <NumberField
                  prefix="R"
                  ariaLabel="Border radius"
                  value={parseNumericCss(snapshot.borderRadius)}
                  fallbackValue={8}
                  placeholder="—"
                  min={0}
                  onChange={(v) => onStyleChange('border-radius', `${v}px`)}
                />
              </div>
            </div>
            {alignBoxControl}
          </>
        ) : (
          <div className="ld-grid-2">
            <div>
              <span className="ld-field-label">Radius</span>
              <NumberField
                prefix="R"
                ariaLabel="Border radius"
                value={parseNumericCss(snapshot.borderRadius)}
                fallbackValue={8}
                placeholder="—"
                min={0}
                onChange={(v) => onStyleChange('border-radius', `${v}px`)}
              />
            </div>
            {alignBoxControl}
          </div>
        )}
      </section>

      {/* Spacing (Padding + Margin estilo Figma UI3) */}
      <section className="ld-section">
        <SpacingControl
          label="Padding"
          cssPrefix="padding"
          selectedEl={selectedEl}
          top={parseNumericCss(snapshot.paddingTop) ?? 0}
          right={parseNumericCss(snapshot.paddingRight) ?? 0}
          bottom={parseNumericCss(snapshot.paddingBottom) ?? 0}
          left={parseNumericCss(snapshot.paddingLeft) ?? 0}
          min={0}
          onStyleChange={onStyleChange}
          onMultiStyleChange={onMultiStyleChange}
        />

        <SpacingControl
          label="Margin"
          cssPrefix="margin"
          selectedEl={selectedEl}
          top={parseNumericCss(snapshot.marginTop) ?? 0}
          right={parseNumericCss(snapshot.marginRight) ?? 0}
          bottom={parseNumericCss(snapshot.marginBottom) ?? 0}
          left={parseNumericCss(snapshot.marginLeft) ?? 0}
          onStyleChange={onStyleChange}
          onMultiStyleChange={onMultiStyleChange}
        />
      </section>
    </div>
  );
}

/** Ícones compactos de espaçamento inspirados no Figma UI3 (Horizontal, Vertical e Lados individuais). */
function IconSpacingX() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.2" />
      <line x1="5" y1="4.25" x2="5" y2="9.75" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="9" y1="4.25" x2="9" y2="9.75" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function IconSpacingY() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.2" />
      <line x1="4.25" y1="5" x2="9.75" y2="5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="4.25" y1="9" x2="9.75" y2="9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function IconIndividualSides() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <line x1="5" y1="1.75" x2="9" y2="1.75" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="5" y1="12.25" x2="9" y2="12.25" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="1.75" y1="5" x2="1.75" y2="9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="12.25" y1="5" x2="12.25" y2="9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Controle de Padding / Margin estilo Figma UI3:
 * - Padrão: 1 linha com Horizontal (L+R) + Vertical (T+B) + botão de expandir lados individuais
 * - Mostra placeholder "Mixed" quando os lados opostos diferem
 * - Expandido: grade 2×2 (T, R, B, L) mantendo o botão de toggle alinhado sem pulo de layout
 */
function SpacingControl({
  label,
  cssPrefix,
  selectedEl,
  top,
  right,
  bottom,
  left,
  min,
  onStyleChange,
  onMultiStyleChange,
}: {
  label: 'Padding' | 'Margin';
  cssPrefix: 'padding' | 'margin';
  selectedEl: HTMLElement;
  top: number;
  right: number;
  bottom: number;
  left: number;
  min?: number;
  onStyleChange: (property: string, value: string) => void;
  onMultiStyleChange: (entries: Array<{ property: string; value: string }>) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);

  // Volta para a visão compacta ao trocar de elemento.
  React.useEffect(() => {
    setExpanded(false);
  }, [selectedEl]);

  const horizVal = left === right ? left : null;
  const vertVal = top === bottom ? top : null;

  const toggleBtn = (
    <button
      type="button"
      className={`ld-icon-btn ld-spacing-toggle${expanded ? ' is-active' : ''}`}
      aria-pressed={expanded}
      aria-label={`Individual ${label.toLowerCase()} sides`}
      title={expanded ? 'Collapse to Horizontal / Vertical' : 'Individual sides'}
      onClick={() => setExpanded((v) => !v)}
    >
      <IconIndividualSides />
    </button>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <div className="ld-section-head">
        <span className="ld-section-title">{label}</span>
      </div>

      {!expanded ? (
        <div className="ld-spacing-row">
          <NumberField
            prefix={<IconSpacingX />}
            ariaLabel={`${label} horizontal`}
            value={horizVal}
            fallbackValue={left}
            placeholder="Mixed"
            min={min}
            onChange={(v) =>
              onMultiStyleChange([
                { property: `${cssPrefix}-left`, value: `${v}px` },
                { property: `${cssPrefix}-right`, value: `${v}px` },
              ])
            }
          />
          <NumberField
            prefix={<IconSpacingY />}
            ariaLabel={`${label} vertical`}
            value={vertVal}
            fallbackValue={top}
            placeholder="Mixed"
            min={min}
            onChange={(v) =>
              onMultiStyleChange([
                { property: `${cssPrefix}-top`, value: `${v}px` },
                { property: `${cssPrefix}-bottom`, value: `${v}px` },
              ])
            }
          />
          {toggleBtn}
        </div>
      ) : (
        <div className="ld-spacing-expanded">
          <div className="ld-grid-2">
            <NumberField
              prefix="T"
              ariaLabel={`${label} top`}
              value={top}
              min={min}
              onChange={(v) => onStyleChange(`${cssPrefix}-top`, `${v}px`)}
            />
            <NumberField
              prefix="R"
              ariaLabel={`${label} right`}
              value={right}
              min={min}
              onChange={(v) => onStyleChange(`${cssPrefix}-right`, `${v}px`)}
            />
            <NumberField
              prefix="B"
              ariaLabel={`${label} bottom`}
              value={bottom}
              min={min}
              onChange={(v) => onStyleChange(`${cssPrefix}-bottom`, `${v}px`)}
            />
            <NumberField
              prefix="L"
              ariaLabel={`${label} left`}
              value={left}
              min={min}
              onChange={(v) => onStyleChange(`${cssPrefix}-left`, `${v}px`)}
            />
          </div>
          {toggleBtn}
        </div>
      )}
    </div>
  );
}

/** Mantém draft local para preservar cursor, espaços finais e quebras de linha ao digitar. */
function CopySection({
  selectedEl,
  hasRichChildren,
  domCopy,
  domHtml,
  onCopyChange,
}: {
  selectedEl: HTMLElement;
  hasRichChildren: boolean;
  domCopy: string;
  domHtml: string;
  onCopyChange: (nextText: string, isHtml?: boolean) => void;
}) {
  const [mode, setMode] = React.useState<'html' | 'text'>(() =>
    hasRichChildren ? 'html' : 'text',
  );
  const [showModeSwitch, setShowModeSwitch] = React.useState(hasRichChildren);

  const activeDomValue = mode === 'html' ? domHtml : domCopy;
  const [draft, setDraft] = React.useState(activeDomValue);
  const lastCommittedRef = React.useRef(activeDomValue);

  // Ao trocar o elemento selecionado, decide automaticamente se abre em HTML ou Text.
  React.useEffect(() => {
    const nextMode: 'html' | 'text' = hasRichChildren ? 'html' : 'text';
    const nextVal = nextMode === 'html' ? domHtml : domCopy;
    setMode(nextMode);
    setShowModeSwitch(hasRichChildren);
    setDraft(nextVal);
    lastCommittedRef.current = nextVal;
  }, [selectedEl]);

  // Sincroniza quando o DOM muda de fora (undo/reset/inline) ou ao alternar HTML <-> Text.
  React.useEffect(() => {
    if (activeDomValue !== lastCommittedRef.current) {
      setDraft(activeDomValue);
      lastCommittedRef.current = activeDomValue;
    }
  }, [activeDomValue]);

  const handleModeChange = (nextMode: 'html' | 'text') => {
    setMode(nextMode);
    const nextVal = nextMode === 'html' ? domHtml : domCopy;
    setDraft(nextVal);
    lastCommittedRef.current = nextVal;
  };

  return (
    <section className="ld-section">
      <div className="ld-section-head">
        <span className="ld-section-title">Copy</span>
        {showModeSwitch && (
          <div className="ld-mini-tabs">
            <SegmentedTabs
              ariaLabel="Copy edit mode"
              value={mode}
              onChange={handleModeChange}
              options={[
                { value: 'html', label: 'HTML' },
                { value: 'text', label: 'Text' },
              ]}
            />
          </div>
        )}
      </div>
      <textarea
        className={`ld-textarea${mode === 'html' ? ' is-code' : ''}`}
        aria-label={mode === 'html' ? 'Element HTML' : 'Element copy'}
        spellCheck={mode === 'text'}
        value={draft}
        onKeyDown={(e) => {
          // Evita que atalhos do site (Space, /, j, k) sequestrem a digitação.
          e.stopPropagation();
        }}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          lastCommittedRef.current = next;
          onCopyChange(next, mode === 'html');
        }}
      />
    </section>
  );
}
