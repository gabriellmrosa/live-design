import React, { useEffect, useMemo, useRef, useState } from 'react';

// Propriedades mais usadas em ajustes ópticos ficam no topo das sugestões.
const PRIORITY_PROPS = [
  'transform',
  'vertical-align',
  'position',
  'top',
  'right',
  'bottom',
  'left',
  'z-index',
  'opacity',
  'display',
  'align-items',
  'align-self',
  'justify-content',
  'justify-self',
  'background',
  'background-color',
  'border',
  'border-color',
  'box-shadow',
  'filter',
  'backdrop-filter',
  'overflow',
  'cursor',
  'pointer-events',
  'white-space',
  'object-fit',
  'aspect-ratio',
  'transition',
  'visibility',
  'flex',
  'flex-shrink',
  'order',
];

const VALUE_SUGGESTIONS: Record<string, string[]> = {
  transform: ['translateY(-4px)', 'translateX(4px)', 'scale(1.05)', 'rotate(0deg)', 'none'],
  'vertical-align': ['middle', 'baseline', 'top', 'bottom', 'text-top', 'text-bottom', 'sub', 'super'],
  position: ['relative', 'absolute', 'fixed', 'sticky', 'static'],
  display: ['flex', 'inline-flex', 'grid', 'block', 'inline-block', 'inline', 'none'],
  'align-items': ['center', 'flex-start', 'flex-end', 'stretch', 'baseline'],
  'align-self': ['center', 'flex-start', 'flex-end', 'stretch', 'auto'],
  'justify-content': ['center', 'space-between', 'flex-start', 'flex-end', 'space-around'],
  'justify-self': ['center', 'start', 'end', 'stretch', 'auto'],
  cursor: ['pointer', 'default', 'grab', 'not-allowed', 'text'],
  overflow: ['hidden', 'auto', 'scroll', 'visible', 'clip'],
  'overflow-x': ['hidden', 'auto', 'scroll', 'visible'],
  'overflow-y': ['hidden', 'auto', 'scroll', 'visible'],
  'pointer-events': ['none', 'auto'],
  'white-space': ['nowrap', 'normal', 'pre-wrap', 'balance'],
  'object-fit': ['cover', 'contain', 'fill', 'none'],
  visibility: ['hidden', 'visible'],
  filter: ['blur(4px)', 'brightness(1.1)', 'grayscale(1)', 'drop-shadow(0 2px 6px rgba(0,0,0,0.2))', 'none'],
  'backdrop-filter': ['blur(8px)', 'saturate(1.2)', 'none'],
  'box-shadow': ['0 4px 12px rgba(0, 0, 0, 0.15)', '0 1px 2px rgba(0, 0, 0, 0.1)', 'none'],
  opacity: ['0', '0.5', '0.8', '1'],
  'z-index': ['1', '10', '50', '100'],
  transition: ['all 150ms ease', 'transform 150ms ease', 'opacity 150ms ease'],
};

let cachedCssProps: string[] | null = null;

/** Obtém a lista real de propriedades CSS suportadas pelo navegador, priorizando as mais usadas. */
function getBrowserCssProperties(): string[] {
  if (cachedCssProps) return cachedCssProps;
  const set = new Set<string>(PRIORITY_PROPS);
  try {
    const cs = window.getComputedStyle(document.documentElement);
    for (let i = 0; i < cs.length; i++) {
      const prop = cs[i];
      if (prop && !prop.startsWith('-webkit-') && !prop.startsWith('--')) {
        set.add(prop);
      }
    }
  } catch {
    // Fallback apenas com PRIORITY_PROPS
  }
  const rest = Array.from(set)
    .filter((p) => !PRIORITY_PROPS.includes(p))
    .sort();
  cachedCssProps = [...PRIORITY_PROPS, ...rest];
  return cachedCssProps;
}

interface AutocompleteContext {
  kind: 'property' | 'value';
  replaceStart: number;
  replaceEnd: number;
  query: string;
  propertyName?: string;
}

/** Analisa a linha sob o cursor para decidir se completa propriedade CSS ou valor. */
function getAutocompleteContext(text: string, cursor: number): AutocompleteContext | null {
  const lineStart = text.lastIndexOf('\n', cursor - 1) + 1;
  const beforeCursor = text.slice(lineStart, cursor);

  // Não sugere dentro de comentário
  if (beforeCursor.includes('/*') && !beforeCursor.includes('*/')) return null;

  // Se há ';' antes do cursor na mesma linha, analisa apenas após o último ';'
  const lastSemi = beforeCursor.lastIndexOf(';');
  const segOffset = lastSemi >= 0 ? lineStart + lastSemi + 1 : lineStart;
  const segment = text.slice(segOffset, cursor);

  const colonIdx = segment.indexOf(':');
  if (colonIdx === -1) {
    const trimmedLeft = segment.replace(/^\s*/, '');
    if (!trimmedLeft) return null;
    if (!/^[a-z-]+$/i.test(trimmedLeft)) return null;
    const tokenStart = cursor - trimmedLeft.length;
    return {
      kind: 'property',
      replaceStart: tokenStart,
      replaceEnd: cursor,
      query: trimmedLeft.toLowerCase(),
    };
  }

  const propName = segment.slice(0, colonIdx).trim().toLowerCase();
  const afterColon = segment.slice(colonIdx + 1);
  const valTrimmed = afterColon.replace(/^\s*/, '');
  const tokenStart = cursor - valTrimmed.length;

  return {
    kind: 'value',
    replaceStart: tokenStart,
    replaceEnd: cursor,
    query: valTrimmed.toLowerCase(),
    propertyName: propName,
  };
}

/** Destaca um valor CSS colorindo funções, números/unidades, cores hex e pontuação. */
function highlightCssValue(val: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe =
    /(#[0-9a-fA-F]{3,8}\b|-?\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|deg|ms|s|fr)?\b|[a-zA-Z_-]+(?=\()|[(),;])/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(val)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(
        <span key={`${keyPrefix}-t${idx++}`} className="ld-css-val">
          {val.slice(lastIdx, match.index)}
        </span>,
      );
    }
    const tok = match[0];
    let cls = 'ld-css-val';
    if (tok === '(' || tok === ')' || tok === ',' || tok === ';') {
      cls = 'ld-css-punct';
    } else if (tok.startsWith('#') || /^-?\d/.test(tok)) {
      cls = 'ld-css-num';
    } else {
      cls = 'ld-css-fn';
    }
    nodes.push(
      <span key={`${keyPrefix}-m${idx++}`} className={cls}>
        {tok}
      </span>,
    );
    lastIdx = match.index + tok.length;
  }

  if (lastIdx < val.length) {
    nodes.push(
      <span key={`${keyPrefix}-e`} className="ld-css-val">
        {val.slice(lastIdx)}
      </span>,
    );
  }
  return nodes;
}

/** Renderiza o texto CSS com syntax highlighting mantendo exatamente os mesmos caracteres/espaços. */
function renderHighlightedCss(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const suffix = lineIdx < lines.length - 1 ? '\n' : '';
    const trimmed = line.trim();
    if (trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      return (
        <React.Fragment key={lineIdx}>
          <span className="ld-css-comment">{line}</span>
          {suffix}
        </React.Fragment>
      );
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const propPart = line.slice(0, colonIdx);
      const restPart = line.slice(colonIdx + 1);
      return (
        <React.Fragment key={lineIdx}>
          <span className="ld-css-prop">{propPart}</span>
          <span className="ld-css-punct">:</span>
          {highlightCssValue(restPart, `l${lineIdx}`)}
          {suffix}
        </React.Fragment>
      );
    }

    return (
      <React.Fragment key={lineIdx}>
        <span className="ld-css-prop">{line}</span>
        {suffix}
      </React.Fragment>
    );
  });
}

/**
 * Mini editor de Custom CSS leve (zero dependências):
 * - Syntax highlighting WCAG AA sincronizado com o textarea
 * - Autocomplete de propriedades reais do Chrome e valores comuns (↑/↓/Tab/Enter)
 * - Auto-indentação no Enter e inserção de 2 espaços no Tab
 */
export function CustomCssEditor({
  value,
  placeholder,
  ariaLabel,
  onChange,
}: {
  value: string;
  placeholder: string;
  ariaLabel: string;
  onChange: (next: string) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const [cursor, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const allProps = useMemo(() => getBrowserCssProperties(), []);

  const acContext = useMemo(
    () => (focused && !dismissed ? getAutocompleteContext(value, cursor) : null),
    [focused, dismissed, value, cursor],
  );

  const suggestions = useMemo(() => {
    if (!acContext) return [];
    if (acContext.kind === 'property') {
      const q = acContext.query;
      const starts = allProps.filter((p) => p.startsWith(q) && p !== q);
      const contains = allProps.filter((p) => !p.startsWith(q) && p.includes(q));
      return [...starts, ...contains].slice(0, 7);
    }
    const prop = acContext.propertyName ?? '';
    const candidates = VALUE_SUGGESTIONS[prop] ?? [];
    const q = acContext.query;
    return candidates
      .filter((v) => v.toLowerCase().includes(q) && v.toLowerCase() !== q)
      .slice(0, 6);
  }, [acContext, allProps]);

  useEffect(() => {
    setActiveIdx(0);
  }, [acContext?.query, acContext?.kind, acContext?.propertyName]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    const pre = preRef.current;
    if (!ta || !pre) return;
    pre.scrollTop = ta.scrollTop;
    pre.scrollLeft = ta.scrollLeft;
  };

  const applySuggestion = (suggestion: string) => {
    if (!acContext || !textareaRef.current) return;
    const before = value.slice(0, acContext.replaceStart);
    const after = value.slice(acContext.replaceEnd);

    let insertText = suggestion;
    let nextCursorOffset = suggestion.length;

    if (acContext.kind === 'property') {
      const alreadyHasColon = /^\s*:/.test(after);
      insertText = alreadyHasColon ? suggestion : `${suggestion}: `;
      nextCursorOffset = insertText.length;
    } else {
      const alreadyHasSemi = /^\s*;/.test(after);
      insertText = alreadyHasSemi ? suggestion : `${suggestion};`;
      nextCursorOffset = insertText.length;
    }

    const nextValue = before + insertText + after;
    const nextCursor = acContext.replaceStart + nextCursorOffset;
    onChange(nextValue);
    setCursor(nextCursor);
    setDismissed(acContext.kind === 'value');

    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();

    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        applySuggestion(suggestions[activeIdx] ?? suggestions[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissed(true);
        return;
      }
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.currentTarget.blur();
      return;
    }

    // Tab sem autocomplete aberto insere 2 espaços de indentação
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      const nextPos = start + 2;
      onChange(next);
      setCursor(nextPos);
      requestAnimationFrame(() => ta.setSelectionRange(nextPos, nextPos));
      return;
    }

    // Enter preserva indentação da linha atual
    if (e.key === 'Enter') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const indentMatch = value.slice(lineStart, start).match(/^\s*/);
      const indent = indentMatch ? indentMatch[0] : '';
      const next = `${value.slice(0, start)}\n${indent}${value.slice(end)}`;
      const nextPos = start + 1 + indent.length;
      onChange(next);
      setCursor(nextPos);
      setDismissed(false);
      requestAnimationFrame(() => ta.setSelectionRange(nextPos, nextPos));
    }
  };

  return (
    <div className="ld-css-editor-wrap">
      <div className="ld-css-editor">
        <pre ref={preRef} className="ld-css-highlight" aria-hidden="true">
          {value ? (
            <>
              {renderHighlightedCss(value)}
              {value.endsWith('\n') ? ' ' : ''}
            </>
          ) : (
            <span className="ld-css-placeholder">{placeholder}</span>
          )}
        </pre>
        <textarea
          ref={textareaRef}
          className="ld-css-textarea"
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={suggestions.length > 0}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          value={value}
          onFocus={(e) => {
            setFocused(true);
            setCursor(e.currentTarget.selectionStart);
          }}
          onBlur={() => {
            setFocused(false);
            setDismissed(false);
          }}
          onScroll={syncScroll}
          onClick={(e) => {
            setDismissed(false);
            setCursor(e.currentTarget.selectionStart);
          }}
          onKeyUp={(e) => {
            setCursor(e.currentTarget.selectionStart);
          }}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            setDismissed(false);
            setCursor(e.target.selectionStart);
            onChange(e.target.value);
          }}
        />
      </div>

      {suggestions.length > 0 && (
        <ul className="ld-css-ac" role="listbox" aria-label="CSS suggestions">
          {suggestions.map((item, idx) => (
            <li
              key={item}
              role="option"
              aria-selected={idx === activeIdx}
              className={`ld-css-ac-item${idx === activeIdx ? ' is-active' : ''}`}
              onMouseDown={(e) => {
                // Evita blur no textarea antes de aplicar a sugestão.
                e.preventDefault();
                applySuggestion(item);
              }}
              onMouseEnter={() => setActiveIdx(idx)}
            >
              <span className="ld-css-ac-text">{item}</span>
              <span className="ld-css-ac-kind">
                {acContext?.kind === 'property' ? 'prop' : 'val'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
