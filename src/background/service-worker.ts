// Service worker (Manifest V3) sem estado em memória.
// Alterna o painel flutuante na aba ativa; se o content script ainda não foi
// injetado nesta aba, injeta sob demanda via activeTab + scripting.

async function toggleInspectorOnTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!tab.id) return;

  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'LIVEDESIGN_TOGGLE' });
  } catch {
    // Content script ainda não carregado nesta aba — injeta agora.
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
    } catch (err) {
      // Páginas protegidas (chrome://, Chrome Web Store) não permitem injeção.
      console.warn('[LiveDesign] Cannot inject on this page:', err);
    }
  }
}

chrome.action.onClicked.addListener(async (tab) => {
  await toggleInspectorOnTab(tab);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-inspector') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    await toggleInspectorOnTab(tab);
  }
});
