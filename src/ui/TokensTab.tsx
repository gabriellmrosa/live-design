import React, { useMemo, useState } from 'react';
import { Palette } from 'lucide-react';
import type { RootToken } from '../lib/types';
import { ColorField } from './primitives';

export function TokensTab({
  tokens,
  onTokenChange,
}: {
  tokens: RootToken[];
  onTokenChange: (name: string, nextValue: string) => void;
}) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tokens;
    return tokens.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.computedValue.toLowerCase().includes(q),
    );
  }, [tokens, query]);

  if (tokens.length === 0) {
    return (
      <div className="ld-empty">
        <Palette size={20} />
        <div className="ld-empty-title">No :root variables found</div>
        <div className="ld-empty-hint">
          Cross-origin stylesheets may restrict reading CSS variables.
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="ld-token-search">
        <input
          type="text"
          className="ld-text-input"
          aria-label="Filter CSS variables"
          placeholder={`Filter ${tokens.length} variables...`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="ld-empty">
          <div className="ld-empty-hint">No matching variables</div>
        </div>
      ) : (
        filtered.slice(0, 120).map((token) => (
          <div key={token.name} className="ld-token-row">
            <span className="ld-token-name" title={token.name}>
              {token.name}
            </span>
            {token.kind === 'color' && token.hexColor ? (
              <ColorField
                ariaLabel={token.name}
                value={token.hexColor}
                onChange={(nextHex) => onTokenChange(token.name, nextHex)}
              />
            ) : (
              <TokenTextField
                name={token.name}
                value={token.computedValue}
                onCommit={(nextVal) => onTokenChange(token.name, nextVal)}
              />
            )}
          </div>
        ))
      )}
    </div>
  );
}

function TokenTextField({
  name,
  value,
  onCommit,
}: {
  name: string;
  value: string;
  onCommit: (next: string) => void;
}) {
  const [draft, setDraft] = useState(value);

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <input
      type="text"
      className="ld-text-input"
      aria-label={name}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const trimmed = draft.trim();
        if (trimmed && trimmed !== value) onCommit(trimmed);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
