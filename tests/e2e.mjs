/**
 * Suite E2E automatizada do LiveDesign em Chrome real (headless via CDP).
 * Testa:
 *  - React 19 real (edição HTML, Text, duplo clique + Esc, duplo clique + substituir tudo, Undo + re-render)
 *  - Modo Text preservando formatação inline (<strong>Nota:</strong> texto normal)
 *  - Limpeza de estilos temporários no patch de copy (antes e depois)
 *  - Grid com gap de 2 valores (4px 12px -> Mixed + delta relativo)
 *  - SpacingControl Figma UI3 (Horizontal/Vertical, Mixed delta, Margin Auto, expandir 2x2)
 *  - Modais nativos <dialog> (Esc em inputs não fecha, remover fecha, desfazer reabre)
 *  - WCAG AA (piso 11px em painel e overlay, abas 12px)
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONTENT_JS_PATH = resolve(ROOT, 'dist/content.js');
if (!existsSync(CONTENT_JS_PATH)) {
  console.error('dist/content.js not found. Run `npm run build` first.');
  process.exit(1);
}
const CONTENT_JS = readFileSync(CONTENT_JS_PATH, 'utf8');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!CHROME) {
  console.error('Chrome/Chromium binary not found. Set CHROME_PATH env var.');
  process.exit(1);
}

// Compila um mini app React 19 real em memória para testar reconciliação Fiber.
const reactBundle = await esbuild.build({
  stdin: {
    contents: `
      import React, { useState } from 'react';
      import { createRoot } from 'react-dom/client';
      function App() {
        const [count, setCount] = useState(0);
        return React.createElement(
          'div',
          { id: 'react-app' },
          React.createElement(
            'h2',
            { id: 'react-title' },
            'Total ',
            count,
            ' ',
            React.createElement('b', null, count % 2 === 0 ? 'par' : 'impar'),
          ),
          React.createElement(
            'button',
            { id: 'react-inc', type: 'button', onClick: () => setCount((c) => c + 1) },
            'Inc',
          ),
        );
      }
      createRoot(document.getElementById('react-root')).render(React.createElement(App));
    `,
    resolveDir: ROOT,
    loader: 'js',
  },
  bundle: true,
  write: false,
  format: 'iife',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const REACT_APP_JS = reactBundle.outputFiles[0].text;

const TEST_HTML = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    :root { --brand: #ff0000; }
    body { margin: 0; padding: 32px; font-family: system-ui, sans-serif; }
    .auto-box { width: 200px; margin: 0 auto; padding: 10px 20px 10px 40px; border: 1px solid #333; }
    .two-gap-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; }
    .flex-col { display: flex; flex-direction: column; width: 400px; }
    .flex-child { width: 120px; margin-left: auto; margin-right: auto; }
    .inline-chip { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; background: #6366f1; border-radius: 6px; }
  </style>
</head>
<body>
  <div id="react-root"></div>
  <h1 id="hero-with-chip">Iterate <span id="inline-chip" class="inline-chip"><svg id="chip-svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" /></svg></span> live</h1>
  <p id="note-p"><strong>Nota:</strong> texto normal</p>
  <div id="auto-box" class="auto-box">Auto Margin Box</div>
  <div id="two-gap-grid" class="two-gap-grid"><span>A</span><span>B</span></div>
  <div class="flex-col"><div id="flex-child" class="flex-child">Flex Child</div></div>
  <dialog id="test-dlg"><p id="dlg-text">Dialog body</p></dialog>
  <script src="/react-app.js"></script>
</body>
</html>`;

const server = createServer((req, res) => {
  if (req.url === '/react-app.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(REACT_APP_JS);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(TEST_HTML);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const debugPort = 9250 + Math.floor(Math.random() * 400);
const profileDir = `/tmp/livedesign-e2e-${Date.now()}`;
mkdirSync(profileDir, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${profileDir}`,
    `--remote-debugging-port=${debugPort}`,
    '--window-size=1280,820',
    `http://127.0.0.1:${port}/`,
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error('CDP failed to start');
}

function createCdp(wsUrl) {
  return new Promise((resolvePromise, rejectPromise) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    ws.addEventListener('open', () => {
      resolvePromise({
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const id = nextId++;
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          ws.close();
        },
      });
    });
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
    ws.addEventListener('error', rejectPromise);
  });
}

try {
  const wsUrl = await waitForTarget();
  const cdp = await createCdp(wsUrl);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await sleep(600);

  // Captura erros globais (ex.: NotFoundError do React que deixaria a página em branco).
  await cdp.send('Runtime.evaluate', {
    expression: `
      window.__pageErrors = [];
      window.addEventListener('error', (e) => window.__pageErrors.push(e.message || String(e)));
      window.addEventListener('unhandledrejection', (e) => window.__pageErrors.push(String(e.reason)));
      window.chrome = {
        runtime: { onMessage: { addListener() {}, removeListener() {} } },
        storage: { local: { async get() { return {}; }, async set() {} } }
      };
    `,
  });
  await cdp.send('Runtime.evaluate', { expression: CONTENT_JS });
  await sleep(300);

  const evalJson = async (fnBody) => {
    const out = await cdp.send('Runtime.evaluate', {
      expression: `(async () => { ${fnBody} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (out.exceptionDetails) {
      throw new Error(JSON.stringify(out.exceptionDetails));
    }
    return out.result.value;
  };

  const results = await evalJson(`
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const sr = () => document.getElementById('livedesign-root').shadowRoot;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const taSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;

    const clickEl = async (el) => {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      await wait(60);
    };
    const triggerReactUpdate = async () => {
      // Pausa inspeção para clicar no botão React real
      sr().querySelector('button[role="switch"]').click();
      await wait(40);
      document.getElementById('react-inc').click();
      await wait(80);
      sr().querySelector('button[role="switch"]').click();
      await wait(40);
      return document.getElementById('react-title') !== null && window.__pageErrors.length === 0;
    };

    const checks = {};
    const reactTitle = document.getElementById('react-title');

    // 1. React: editar no campo Copy em modo HTML e atualizar estado React
    await clickEl(reactTitle);
    const ta1 = sr().querySelector('textarea');
    taSetter.call(ta1, 'Total 0 <b>editado</b>');
    ta1.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(60);
    checks.reactSurvivesHtmlModeEdit = await triggerReactUpdate();

    // Reset antes do próximo cenário
    sr().querySelector('.ld-btn-danger').click();
    await wait(60);
    checks.reactSurvivesResetAfterHtmlEdit = await triggerReactUpdate();

    // 2. React: duplo clique, digitar algo e apertar Esc -> React continua vivo
    reactTitle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await wait(50);
    reactTitle.childNodes[0].nodeValue = 'Mudado antes do Esc ';
    reactTitle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    reactTitle.dispatchEvent(new FocusEvent('blur'));
    await wait(60);
    checks.reactSurvivesDblClickTypeAndEsc = await triggerReactUpdate();

    // 3. React: duplo clique, apagar tudo (inclusive <b>), digitar novo texto e Enter -> React continua vivo
    reactTitle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await wait(50);
    reactTitle.textContent = 'Texto totalmente novo';
    reactTitle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    reactTitle.dispatchEvent(new FocusEvent('blur'));
    await wait(60);
    checks.reactTitleShowsNewText = reactTitle.textContent === 'Texto totalmente novo';
    checks.reactSurvivesDblClickReplaceAll = await triggerReactUpdate();

    // 4. React: Undo da edição por duplo clique -> React continua vivo
    const changesTab = Array.from(sr().querySelectorAll('[role="tab"]')).find((t) => t.textContent.includes('Changes'));
    changesTab.click();
    await wait(50);
    sr().querySelector('button[aria-label="Revert copy change"]').click();
    await wait(60);
    checks.reactSurvivesUndoDblClick = await triggerReactUpdate();

    // 5. Modo Text não deixa o parágrafo todo em negrito (<strong>Nota:</strong> texto normal -> !)
    const noteP = document.getElementById('note-p');
    await clickEl(noteP);
    const textTab = Array.from(sr().querySelectorAll('[role="tab"]')).find((t) => t.textContent === 'Text');
    textTab.click();
    await wait(50);
    const noteTa = sr().querySelector('textarea');
    taSetter.call(noteTa, 'Nota: texto normal!');
    noteTa.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(60);
    checks.textModeKeepsStrongScoped =
      noteP.querySelector('strong').textContent === 'Nota:' &&
      noteP.textContent === 'Nota: texto normal!';

    // 6. Duplo clique no pai após estilizar filho não vaza estilo temporário no patch (antes nem depois)
    sr().querySelector('.ld-btn-danger').click();
    await wait(60);
    const strongChild = noteP.querySelector('strong');
    await clickEl(strongChild);
    const sizeInp = sr().querySelector('input[aria-label="Font size"]');
    setter.call(sizeInp, '40');
    sizeInp.dispatchEvent(new Event('input', { bubbles: true }));
    sizeInp.dispatchEvent(new FocusEvent('blur'));
    await wait(60);
    noteP.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await wait(50);
    noteP.childNodes[1].nodeValue = ' texto alterado';
    noteP.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    noteP.dispatchEvent(new FocusEvent('blur'));
    await wait(60);
    sr().querySelector('.ld-cta').click();
    await wait(60);
    const patchText = sr().querySelector('.ld-code-preview').textContent;
    const copySection = patchText.split('### ')[1] || patchText;
    checks.dblClickPatchHasNoTempStyles = !copySection.includes('font-size: 40px');
    sr().querySelector('button[aria-label="Close"]').click();
    await wait(50);

    // 7. Grid com gap: 4px 12px mostra "Mixed" e ↑ vira 5px / 13px (não 1px)
    const twoGap = document.getElementById('two-gap-grid');
    await clickEl(twoGap);
    const gapInp = sr().querySelector('input[aria-label="Gap"]');
    checks.twoValueGapShowsMixed = gapInp.value === '' && gapInp.placeholder === 'Mixed';
    gapInp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    await wait(60);
    checks.twoValueGapArrowUpPreservesDiff = twoGap.style.rowGap === '5px' && twoGap.style.columnGap === '13px';

    // 8. Margin: 0 auto mostra "Auto" e Padding Mixed (40px / 20px) + ↑ vira 41px / 21px
    const autoBox = document.getElementById('auto-box');
    await clickEl(autoBox);
    const marginH = sr().querySelector('input[aria-label="Margin horizontal"]');
    checks.autoMarginShowsAuto = marginH.value === '' && marginH.placeholder === 'Auto';
    const padH = sr().querySelector('input[aria-label="Padding horizontal"]');
    checks.mixedPaddingShowsMixed = padH.value === '' && padH.placeholder === 'Mixed';
    padH.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    await wait(60);
    checks.mixedPaddingArrowUpAddsDelta = autoBox.style.paddingLeft === '41px' && autoBox.style.paddingRight === '21px';

    // 9. Etiqueta de seleção no overlay tem 11px (>= piso WCAG)
    const overlayBadge = document.getElementById('livedesign-overlay').shadowRoot.querySelector('.select-badge');
    checks.overlayBadgeFont11px = window.getComputedStyle(overlayBadge).fontSize === '11px';

    // 10. Esc num campo do painel não fecha <dialog> e desfazer remoção de <dialog> reabre o modal
    const dlg = document.getElementById('test-dlg');
    dlg.showModal();
    await wait(60);
    await clickEl(document.getElementById('dlg-text'));
    const dlgSizeInp = sr().querySelector('input[aria-label="Font size"]');
    dlgSizeInp.focus();
    dlgSizeInp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await wait(50);
    checks.escInPanelInputDoesNotCloseDialog = dlg.open === true;

    await clickEl(dlg);
    sr().querySelector('button[aria-label="Remove element"]').click();
    await wait(60);
    const closedOnRemove = !dlg.open;
    const chTab2 = Array.from(sr().querySelectorAll('[role="tab"]')).find((t) => t.textContent.includes('Changes'));
    chTab2.click();
    await wait(50);
    sr().querySelector('button[aria-label="Restore removed element"]').click();
    await wait(60);
    checks.undoRemoveReopensDialog = closedOnRemove && dlg.open === true;

    // 11. Clique direto no ícone/chip inline dentro do <h1> seleciona span#inline-chip (não sobe pro h1)
    const chipSvg = document.getElementById('chip-svg');
    const chipSpan = document.getElementById('inline-chip');
    await clickEl(chipSvg);
    const activeCrumb = sr().querySelector('.ld-crumb.is-current');
    checks.inlineChipSelectedDirectly = activeCrumb && activeCrumb.textContent === 'span#inline-chip';

    // 12. Custom CSS colapsado: autocomplete de propriedade + valor, syntax highlight, ao vivo e reversível
    const customBtn = Array.from(sr().querySelectorAll('button.ld-collapse-trigger')).find((b) =>
      b.textContent.includes('Custom CSS'),
    );
    const initiallyCollapsed = customBtn && customBtn.getAttribute('aria-expanded') === 'false';
    customBtn.click();
    await wait(50);
    const customTa = sr().querySelector('textarea[aria-label="Custom CSS"]');
    customTa.focus();
    await wait(30);
    // Digitar "tra" abre autocomplete de propriedades e Tab completa "transform: "
    taSetter.call(customTa, '  tra');
    customTa.setSelectionRange(5, 5);
    customTa.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(50);
    const acList1 = sr().querySelector('.ld-css-ac');
    const propAcVisible = acList1 !== null && acList1.textContent.includes('transform');
    customTa.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    await wait(60);
    const propCompleted = customTa.value === '  transform: ';
    // Após "transform: ", autocomplete de valor sugere "translateY(-4px)" e Tab completa + aplica ao vivo
    const acList2 = sr().querySelector('.ld-css-ac');
    const valAcVisible = acList2 !== null && acList2.textContent.includes('translateY(-4px)');
    customTa.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    await wait(60);
    const appliesValidLiveCss = chipSpan.style.transform === 'translateY(-4px)';
    // Syntax highlighting renderiza spans coloridos de propriedade, função e número
    const hasSyntaxHighlight =
      sr().querySelector('.ld-css-highlight .ld-css-prop') !== null &&
      sr().querySelector('.ld-css-highlight .ld-css-fn') !== null &&
      sr().querySelector('.ld-css-highlight .ld-css-num') !== null;
    // Digitação incompleta não aplica no DOM; apagar reverte
    taSetter.call(customTa, '  transform: translateY(-4');
    customTa.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(50);
    const ignoresIncompleteCss = chipSpan.style.transform === '';
    checks.customCssLiveAndReversible =
      initiallyCollapsed &&
      propAcVisible &&
      propCompleted &&
      valAcVisible &&
      appliesValidLiveCss &&
      hasSyntaxHighlight &&
      ignoresIncompleteCss;

    checks.zeroPageErrors = window.__pageErrors.length === 0;
    return checks;
  `);

  console.log(JSON.stringify(results, null, 2));
  const failed = Object.entries(results).filter(([, ok]) => !ok);
  if (failed.length > 0) {
    console.error('FAILED CHECKS:', failed);
    process.exitCode = 1;
  } else {
    console.log(`ALL ${Object.keys(results).length} E2E CHECKS PASSED!`);
  }

  cdp.close();
} finally {
  chrome.kill('SIGTERM');
  server.close();
  await sleep(200);
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {}
}
