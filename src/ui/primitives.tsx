import React, { useEffect, useRef, useState } from 'react';
import { isValidCssColor, resolveAnyColorToHex } from '../lib/dom-utils';

interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  badge?: number;
  title?: string;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <div
      className={`ld-segmented${disabled ? ' is-disabled' : ''}`}
      role="tablist"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            disabled={disabled}
            aria-selected={selected}
            title={disabled ? 'Not applicable to this element' : opt.title}
            className={`ld-segmented-btn${selected ? ' is-selected' : ''}`}
            onClick={() => {
              if (!disabled) onChange(opt.value);
            }}
          >
            {opt.label}
            {typeof opt.badge === 'number' && opt.badge > 0 && (
              <span className="ld-tab-badge">{opt.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  ariaLabel,
  title,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      title={title}
      className={`ld-switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="ld-switch-thumb" />
    </button>
  );
}

/** Faz parse estrito de número (aceita vírgula decimal e sufixo opcional `px`; recusa `%`/`rem`/texto). */
function parseStrictPxInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^-?\d+(?:[.,]\d+)?(?:\s*px)?$/i.test(trimmed)) return null;
  const normalized = trimmed.replace(/\s*px$/i, '').replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Campo numérico compacto estilo Figma:
 * - Só aplica mudança quando o usuário realmente edita (Tab/blur sem edição não cria diff falso)
 * - Aceita vírgula decimal e recusa unidades incompatíveis (% / rem) sem converter calado
 * - Setas ↑/↓ partem de `fallbackValue` quando o campo está vazio (ex.: Auto/None)
 * - Arrastar horizontalmente no prefixo faz scrub suave ao vivo
 */
export function NumberField({
  prefix,
  value,
  fallbackValue = 0,
  unit = '',
  step = 1,
  min,
  placeholder = 'Auto',
  ariaLabel,
  onChange,
  onDelta,
}: {
  prefix: React.ReactNode;
  value: number | null;
  fallbackValue?: number;
  unit?: string;
  step?: number;
  min?: number;
  placeholder?: string;
  ariaLabel: string;
  onChange: (next: number) => void;
  /** Quando value é null (ex.: "Mixed"), setas e scrub aplicam delta relativo em cada lado sem igualá-los. */
  onDelta?: (delta: number) => void;
}) {
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const dirtyRef = useRef(false);
  const scrubbingRef = useRef<{ startX: number; startVal: number } | null>(null);

  useEffect(() => {
    setDraft(value === null ? '' : String(value));
    dirtyRef.current = false;
  }, [value]);

  const clampAndCommit = (raw: number) => {
    const clamped = min !== undefined ? Math.max(min, raw) : raw;
    const rounded = Math.round(clamped * 100) / 100;
    if (value !== null && rounded === value) return;
    onChange(rounded);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const parsedDraft = parseStrictPxInput(draft);
      const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
      dirtyRef.current = false;
      if (parsedDraft === null && value === null && onDelta) {
        onDelta(delta);
        return;
      }
      const current = parsedDraft ?? value ?? fallbackValue;
      clampAndCommit(current + delta);
    } else if (e.key === 'Enter') {
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      dirtyRef.current = false;
      setDraft(value === null ? '' : String(value));
      e.currentTarget.blur();
    }
  };

  const handleBlur = () => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;

    const parsed = parseStrictPxInput(draft);
    if (parsed !== null) {
      clampAndCommit(parsed);
    } else {
      // Recusa valor inválido ou unidade não suportada restaurando o valor anterior.
      setDraft(value === null ? '' : String(value));
    }
  };

  const handleScrubStart = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    const isMixedDelta = value === null && Boolean(onDelta);
    const startVal = value ?? fallbackValue;
    let hasMoved = false;
    let lastEmitted = startVal;
    let lastDelta = 0;
    scrubbingRef.current = { startX: e.clientX, startVal };

    const onMove = (moveEvent: PointerEvent) => {
      if (!scrubbingRef.current) return;
      const dx = moveEvent.clientX - scrubbingRef.current.startX;
      if (!hasMoved && Math.abs(dx) < 2) return;
      hasMoved = true;
      const factor = moveEvent.shiftKey ? 10 : 1;
      const totalDelta = Math.round(dx / 2) * step * factor;
      if (isMixedDelta && onDelta) {
        const diff = Math.round((totalDelta - lastDelta) * 100) / 100;
        if (diff !== 0) {
          lastDelta = totalDelta;
          onDelta(diff);
        }
        return;
      }
      const raw = scrubbingRef.current.startVal + totalDelta;
      const clamped = min !== undefined ? Math.max(min, raw) : raw;
      const rounded = Math.round(clamped * 100) / 100;
      if (rounded !== lastEmitted) {
        lastEmitted = rounded;
        onChange(rounded);
      }
    };

    const onUp = () => {
      scrubbingRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="ld-num-field">
      <span
        className="ld-num-prefix"
        onPointerDown={handleScrubStart}
        title="Drag to scrub"
      >
        {prefix}
      </span>
      <input
        type="text"
        inputMode="decimal"
        className="ld-num-input"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={draft}
        onChange={(e) => {
          dirtyRef.current = true;
          setDraft(e.target.value);
        }}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
      />
      {unit && <span className="ld-num-unit">{unit}</span>}
    </div>
  );
}

export function ColorField({
  value,
  ariaLabel,
  onChange,
}: {
  value: string;
  ariaLabel: string;
  onChange: (nextColor: string) => void;
}) {
  const safeHex = resolveAnyColorToHex(value) ?? '#ffffff';
  const [draft, setDraft] = useState(value);
  const dirtyRef = useRef(false);

  useEffect(() => {
    setDraft(value);
    dirtyRef.current = false;
  }, [value]);

  const commitDraft = () => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;

    const trimmed = draft.trim();
    if (!trimmed || !isValidCssColor(trimmed)) {
      // Recusa strings inválidas (ex.: "banana") restaurando o valor anterior.
      setDraft(value);
      return;
    }
    if (trimmed !== value) {
      onChange(trimmed);
    }
  };

  return (
    <div className="ld-color-field">
      <span className="ld-swatch-wrap" style={{ background: value }}>
        <input
          type="color"
          className="ld-swatch-input"
          aria-label={ariaLabel}
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
        />
      </span>
      <input
        type="text"
        className="ld-num-input"
        aria-label={`${ariaLabel} value`}
        value={draft}
        onChange={(e) => {
          dirtyRef.current = true;
          setDraft(e.target.value);
        }}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            dirtyRef.current = false;
            setDraft(value);
            e.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}
