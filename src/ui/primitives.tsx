import React, { useEffect, useRef, useState } from 'react';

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
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="ld-segmented" role="tablist" aria-label={ariaLabel}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            title={opt.title}
            className={`ld-segmented-btn${selected ? ' is-selected' : ''}`}
            onClick={() => onChange(opt.value)}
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

/**
 * Campo numérico compacto estilo Figma:
 * - Digita valor e aplica em Enter/blur
 * - Setas ↑/↓ ajustam por `step` (Shift: 10×)
 * - Arrastar horizontalmente no prefixo faz scrub suave ao vivo
 */
export function NumberField({
  prefix,
  value,
  unit = 'px',
  step = 1,
  min,
  placeholder = 'Auto',
  ariaLabel,
  onChange,
}: {
  prefix: string;
  value: number | null;
  unit?: string;
  step?: number;
  min?: number;
  placeholder?: string;
  ariaLabel: string;
  onChange: (next: number) => void;
}) {
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const scrubbingRef = useRef<{ startX: number; startVal: number } | null>(null);

  useEffect(() => {
    setDraft(value === null ? '' : String(value));
  }, [value]);

  const clampAndCommit = (raw: number) => {
    const clamped = min !== undefined ? Math.max(min, raw) : raw;
    const rounded = Math.round(clamped * 100) / 100;
    onChange(rounded);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const base = parseFloat(draft);
      const current = Number.isFinite(base) ? base : 0;
      const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
      clampAndCommit(current + delta);
    } else if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  const handleBlur = () => {
    const parsed = parseFloat(draft);
    if (Number.isFinite(parsed)) {
      clampAndCommit(parsed);
    } else {
      setDraft(value === null ? '' : String(value));
    }
  };

  const handleScrubStart = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    const startVal = value ?? 0;
    scrubbingRef.current = { startX: e.clientX, startVal };

    const onMove = (moveEvent: PointerEvent) => {
      if (!scrubbingRef.current) return;
      const dx = moveEvent.clientX - scrubbingRef.current.startX;
      const factor = moveEvent.shiftKey ? 10 : 1;
      clampAndCommit(scrubbingRef.current.startVal + Math.round(dx / 2) * step * factor);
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
        onChange={(e) => setDraft(e.target.value)}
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
  onChange: (nextHex: string) => void;
}) {
  const safeHex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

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
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const trimmed = draft.trim();
          if (trimmed && trimmed !== value) onChange(trimmed);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </div>
  );
}
