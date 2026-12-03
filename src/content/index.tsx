import React from 'react';
import { createRoot } from 'react-dom/client';
import { OVERLAY_HOST_ID, ROOT_HOST_ID } from '../lib/dom-utils';
import tokensCss from '../styles/tokens.css?inline';
import panelCss from '../styles/panel.css?inline';
import { FloatingInspector } from '../ui/FloatingInspector';

declare global {
  interface Window {
    __livedesignCleanup?: () => void;
  }
}

// Se a extensão foi recarregada em uma aba já aberta, limpa a instância anterior órfã antes de remontar.
if (typeof window.__livedesignCleanup === 'function') {
  try {
    window.__livedesignCleanup();
  } catch {
    // Ignora erros de contexto invalidado da versão anterior
  }
}
document.getElementById(ROOT_HOST_ID)?.remove();
document.getElementById(OVERLAY_HOST_ID)?.remove();

const host = document.createElement('div');
host.id = ROOT_HOST_ID;
// popover="manual" coloca o host na Top Layer do Chrome — assim o painel continua clicável
// mesmo quando a página abre um <dialog> nativo com showModal().
host.setAttribute('popover', 'manual');
host.style.cssText =
  'position:fixed;inset:0;width:100vw;height:100vh;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none;z-index:2147483647;';

const shadow = host.attachShadow({ mode: 'open' });

const styleEl = document.createElement('style');
// Reabilita pointer-events apenas nos elementos da extensão dentro do Shadow DOM.
styleEl.textContent = `
  ${tokensCss}
  ${panelCss}
  .ld-panel, .ld-pill, .ld-modal-backdrop { pointer-events: auto; }
`;

const mountNode = document.createElement('div');
shadow.append(styleEl, mountNode);
document.documentElement.appendChild(host);

const elevateToTopLayer = () => {
  try {
    if (typeof host.showPopover === 'function') {
      if (host.matches(':popover-open')) {
        host.hidePopover();
      }
      host.showPopover();
    }
  } catch {
    // Fallback automático para z-index máximo caso popover não esteja disponível
  }
};

elevateToTopLayer();

// Quando um <dialog> nativo abre em showModal(), o Chrome marca tudo fora dele como inert.
// Mover o host para dentro do <dialog:modal> ativo (e devolver ao fechar) mantém o painel 100% interativo.
const syncHostForNativeDialogs = () => {
  const openModals = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).filter(
    (d) => {
      try {
        return d.matches(':modal');
      } catch {
        return false;
      }
    },
  );
  const topModal = openModals[openModals.length - 1];
  const desiredParent: HTMLElement = topModal ?? document.documentElement;
  if (host.parentElement !== desiredParent) {
    desiredParent.appendChild(host);
    elevateToTopLayer();
  }
};

syncHostForNativeDialogs();

const dialogObserver = new MutationObserver((mutations) => {
  for (const m of mutations) {
    if (
      (m.type === 'attributes' && m.attributeName === 'open' && m.target instanceof HTMLDialogElement) ||
      m.type === 'childList'
    ) {
      syncHostForNativeDialogs();
      break;
    }
  }
});
dialogObserver.observe(document.documentElement, {
  subtree: true,
  attributes: true,
  childList: true,
  attributeFilter: ['open'],
});

// Bloqueia vazamento de teclado do painel para listeners do window/document do site.
const stopHostKeyLeak = (e: Event) => {
  e.stopPropagation();
};
host.addEventListener('keydown', stopHostKeyLeak);
host.addEventListener('keyup', stopHostKeyLeak);
host.addEventListener('keypress', stopHostKeyLeak);

const root = createRoot(mountNode);

window.__livedesignCleanup = () => {
  dialogObserver.disconnect();
  host.removeEventListener('keydown', stopHostKeyLeak);
  host.removeEventListener('keyup', stopHostKeyLeak);
  host.removeEventListener('keypress', stopHostKeyLeak);
  root.unmount();
  host.remove();
  document.getElementById(OVERLAY_HOST_ID)?.remove();
};

root.render(
  <React.StrictMode>
    <FloatingInspector />
  </React.StrictMode>,
);
