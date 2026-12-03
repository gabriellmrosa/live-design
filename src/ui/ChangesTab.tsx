import React from 'react';
import { GitCompare, Undo2 } from 'lucide-react';
import type { ChangeRecord } from '../lib/types';

export function ChangesTab({
  changes,
  onRevert,
  onSelectElement,
}: {
  changes: ChangeRecord[];
  onRevert: (id: string) => void;
  onSelectElement: (el: HTMLElement) => void;
}) {
  if (changes.length === 0) {
    return (
      <div className="ld-empty">
        <GitCompare size={20} />
        <div className="ld-empty-title">No edits yet</div>
        <div className="ld-empty-hint">
          Adjust tokens, typography, spacing, or copy to build a patch.
        </div>
      </div>
    );
  }

  return (
    <div>
      {changes.map((item) => {
        if (item.kind === 'token') {
          return (
            <div key={item.id} className="ld-change-row">
              <div className="ld-change-meta">
                <span className="ld-change-target">:root · {item.tokenName}</span>
                <span className="ld-change-diff">
                  <span className="ld-change-before">{item.before}</span>
                  {item.after}
                </span>
              </div>
              <button
                type="button"
                className="ld-icon-btn is-quiet"
                aria-label={`Revert ${item.tokenName}`}
                title="Revert"
                onClick={() => onRevert(item.id)}
              >
                <Undo2 size={13} />
              </button>
            </div>
          );
        }

        if (item.kind === 'copy') {
          return (
            <div key={item.id} className="ld-change-row">
              <div
                className="ld-change-meta"
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectElement(item.element)}
              >
                <span className="ld-change-target" title={item.context.selector}>
                  copy · {item.context.selector}
                </span>
                <span className="ld-change-diff">
                  <span className="ld-change-before">{item.before}</span>
                  {item.after}
                </span>
              </div>
              <button
                type="button"
                className="ld-icon-btn is-quiet"
                aria-label="Revert copy change"
                title="Revert"
                onClick={() => onRevert(item.id)}
              >
                <Undo2 size={13} />
              </button>
            </div>
          );
        }

        if (item.kind === 'remove') {
          return (
            <div key={item.id} className="ld-change-row">
              <div className="ld-change-meta">
                <span className="ld-change-target" title={item.context.selector}>
                  remove · {item.context.selector}
                </span>
                <span className="ld-change-diff" style={{ color: 'var(--danger-fg)' }}>
                  Remove element
                </span>
              </div>
              <button
                type="button"
                className="ld-icon-btn is-quiet"
                aria-label="Restore removed element"
                title="Undo remove"
                onClick={() => onRevert(item.id)}
              >
                <Undo2 size={13} />
              </button>
            </div>
          );
        }

        return (
          <div key={item.id} className="ld-change-row">
            <div
              className="ld-change-meta"
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectElement(item.element)}
            >
              <span className="ld-change-target" title={item.context.selector}>
                {item.property} · {item.context.selector}
              </span>
              <span className="ld-change-diff">
                <span className="ld-change-before">{item.beforeComputed}</span>
                {item.after}
              </span>
            </div>
            <button
              type="button"
              className="ld-icon-btn is-quiet"
              aria-label={`Revert ${item.property}`}
              title="Revert"
              onClick={() => onRevert(item.id)}
            >
              <Undo2 size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
