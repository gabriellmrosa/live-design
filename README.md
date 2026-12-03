# LiveDesign

A floating Figma/Framer-style visual inspector Chrome Extension (Manifest V3) that runs directly over any live website. Iterate on CSS variables, typography, spacing, dimensions, and copy in the real DOM — then click **Publish** to export a structured patch/prompt for your AI coding agent (Claude, Cursor, Antigravity, ChatGPT) to apply in code and open a PR.

## Features

- **Floating Shadow DOM panel:** Does not shrink the page viewport (great for real responsive review), fully isolated from page CSS, draggable, and collapsible into a compact pill (`Alt + D` or extension icon).
- **Smart DOM inspection:** Figma-style hover/selection box with live dimensions, hierarchy breadcrumbs, smart text-block selection (`Alt`/`Cmd + click` for deep-select), and `Esc` to pause inspect mode.
- **Live design controls:**
  - **Typography:** Font size, weight, line-height, letter-spacing, color, alignment.
  - **Size & Spacing:** Width, max-width, gap, border-radius, padding, margin (with Figma-style drag scrubbing and `↑`/`↓` + `Shift` stepping).
  - **Copy (`Text` & `HTML`):** Edit plain text or switch to live `innerHTML` editing for paragraphs with styled `<span>`/`<strong>`/`<a>` children — plus double-click inline editing directly on the page.
  - **Tokens (`:root`):** Scans and edits CSS custom properties globally with instant preview.
- **Change Ledger & Publish:** Track every edit with individual undo and Reset All, then export a structured **LLM Prompt (Markdown diff)** or **JSON** payload (with optional per-domain GitHub repository memory).

## Local Development

```bash
npm install
npm run build        # production bundle in dist/
npm run dev          # watch mode for content script
npm run typecheck    # TypeScript check
```

### Load in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the `dist/` folder
4. Open any website and click the **LiveDesign** icon (or press `Alt + D`)

## Privacy

LiveDesign runs 100% locally in your browser. It has no backend, no analytics, and never transmits page content or edits anywhere. The only persisted data is the optional GitHub repository URL per hostname in `chrome.storage.local`.
