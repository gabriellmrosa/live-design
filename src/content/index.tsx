import React from 'react';
import { createRoot } from 'react-dom/client';
import { ROOT_HOST_ID } from '../lib/dom-utils';
import tokensCss from '../styles/tokens.css?inline';
import panelCss from '../styles/panel.css?inline';
import { FloatingInspector } from '../ui/FloatingInspector';

// Evita montar duas instâncias caso o script seja injetado novamente na mesma aba.
if (!document.getElementById(ROOT_HOST_ID)) {
  const host = document.createElement('div');
  host.id = ROOT_HOST_ID;
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';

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

  const root = createRoot(mountNode);

  const handleClose = () => {
    root.unmount();
    host.remove();
  };

  root.render(
    <React.StrictMode>
      <FloatingInspector onRequestClose={handleClose} />
    </React.StrictMode>,
  );
}
