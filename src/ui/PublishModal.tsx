import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, GitBranch, X } from 'lucide-react';
import { buildPublishPayload, type ExportFormat } from '../lib/patch-exporter';
import type { ChangeRecord } from '../lib/types';
import { SegmentedTabs } from './primitives';

const REPOS_STORAGE_KEY = 'livedesign_repos_by_host';

export function PublishModal({
  changes,
  onClose,
}: {
  changes: ChangeRecord[];
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>('prompt');
  const [repo, setRepo] = useState('');
  const [copied, setCopied] = useState(false);
  const previewRef = useRef<HTMLPreElement | null>(null);

  // Carrega o repositório salvo para este domínio (se o usuário já informou antes).
  useEffect(() => {
    let active = true;
    const host = window.location.hostname;
    (async () => {
      try {
        const result = await chrome.storage.local.get(REPOS_STORAGE_KEY);
        const map = (result?.[REPOS_STORAGE_KEY] ?? {}) as Record<string, string>;
        if (active && typeof map[host] === 'string') {
          setRepo(map[host]);
        }
      } catch {
        // Ignora se storage não estiver acessível
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleRepoChange = async (next: string) => {
    setRepo(next);
    setCopied(false);
    const host = window.location.hostname;
    try {
      const result = await chrome.storage.local.get(REPOS_STORAGE_KEY);
      const map = { ...((result?.[REPOS_STORAGE_KEY] ?? {}) as Record<string, string>) };
      if (next.trim()) {
        map[host] = next.trim();
      } else {
        delete map[host];
      }
      await chrome.storage.local.set({ [REPOS_STORAGE_KEY]: map });
    } catch {
      // Ignora erro de storage
    }
  };

  // Trava scroll e atalhos da página atrás enquanto o modal está aberto.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    const onWheelOrTouch = (e: Event) => {
      const path = e.composedPath();
      const insidePreview = previewRef.current && path.includes(previewRef.current);
      if (insidePreview) {
        // Permite rolar o preview, mas impede smooth-scrollers do site de ouvirem o evento.
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('wheel', onWheelOrTouch, { capture: true, passive: false });
    window.addEventListener('touchmove', onWheelOrTouch, { capture: true, passive: false });

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('wheel', onWheelOrTouch, true);
      window.removeEventListener('touchmove', onWheelOrTouch, true);
    };
  }, [onClose]);

  const payload = useMemo(
    () => buildPublishPayload(changes, format, { repo }),
    [changes, format, repo],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback para contextos onde Clipboard API exige seleção
      const ta = document.createElement('textarea');
      ta.value = payload;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      className="ld-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Publish patch"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ld-modal">
        <div className="ld-modal-head">
          <span className="ld-modal-title">Publish Patch</span>
          <button
            type="button"
            className="ld-icon-btn is-quiet"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="ld-modal-body">
          <div className="ld-repo-field">
            <GitBranch size={13} className="ld-repo-icon" />
            <input
              type="text"
              className="ld-num-input"
              aria-label="GitHub repository (optional)"
              placeholder="github.com/owner/repo (optional)"
              value={repo}
              onChange={(e) => {
                void handleRepoChange(e.target.value);
              }}
            />
          </div>
          <SegmentedTabs
            ariaLabel="Export format"
            value={format}
            onChange={(next) => {
              setFormat(next);
              setCopied(false);
            }}
            options={[
              { value: 'prompt', label: 'LLM Prompt' },
              { value: 'json', label: 'JSON' },
            ]}
          />
          <pre ref={previewRef} className="ld-code-preview">{payload}</pre>
        </div>

        <div className="ld-modal-foot">
          <button type="button" className="ld-btn" onClick={onClose}>
            Close
          </button>
          <button type="button" className="ld-cta" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy Patch'}
          </button>
        </div>
      </div>
    </div>
  );
}
