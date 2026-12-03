<p align="center">
  <img src="public/icons/icon-128.png" width="72" height="72" alt="LiveDesign icon" />
</p>

<h1 align="center">LiveDesign</h1>

<p align="center">
  <strong>A Figma-style floating inspector for live websites — tweak tokens, typography, spacing, and copy in the browser, then export an AI-ready patch for a PR.</strong>
</p>

<p align="center">
  <a href="https://gabriellmrosa.github.io/live-design/"><strong>Website</strong></a>
  &nbsp;·&nbsp;
  <a href="#quick-start">Quick Start</a>
  &nbsp;·&nbsp;
  <a href="PRIVACY.md">Privacy</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/gabriellmrosa/live-design/issues">Issues</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-1c1c1e?style=flat-square&logo=googlechrome&logoColor=f4f4f6" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/React-19-1c1c1e?style=flat-square&logo=react&logoColor=f4f4f6" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-1c1c1e?style=flat-square&logo=typescript&logoColor=f4f4f6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/CSS%20Isolation-Shadow%20DOM-1c1c1e?style=flat-square" alt="Shadow DOM" />
  <img src="https://img.shields.io/badge/Backend-None%20(100%25%20Local)-1c1c1e?style=flat-square" alt="100% Local" />
  <img src="https://img.shields.io/badge/License-MIT-1c1c1e?style=flat-square" alt="MIT License" />
</p>

---

## Why LiveDesign?

Designers don't always want AI to *generate* a design from scratch — they want to **iterate directly on what is already live**: fine-tuning CSS variables, type scale, line-height, spacing, container widths, and copy with real pixels and real content.

**LiveDesign** puts a clean, non-intrusive floating inspector on top of any live site (production, staging, or `localhost`), records every tweak in a structured **Change Ledger**, and exports a clean diff prompt you paste into **Claude, Cursor, Antigravity, or ChatGPT** to apply directly to your codebase and open a PR.

---

## Workflow

1. **Inspect & Tweak Live** — Click the **LiveDesign** icon (or press `Alt + D`) on any site. Hover and click elements to adjust typography, spacing, dimensions, `:root` CSS variables, and copy in real time.
2. **Review Changes** — Every edit is tracked in the **Changes** tab with individual Undo and one-click Reset.
3. **Publish Patch** — Click **Publish**, optionally attach your GitHub repo (saved per domain), and copy the structured **LLM Prompt** or **JSON** patch into your AI coding agent to open the PR.

---

## Features

| Area | What you can do |
| :--- | :--- |
| **Floating Shadow DOM UI** | Floats over the page without shrinking viewport width. Draggable header, solid Figma-inspired dark theme, and collapsible into a minimal corner pill. |
| **Smart Element Selection** | Hover & selection overlays with live dimensions (`W × H`), ancestor breadcrumbs, smart text-block selection (`Alt`/`Cmd + click` for deep-select), and `Esc` to pause inspect mode. |
| **Typography** | Live controls for `font-size`, `font-weight`, `line-height`, `letter-spacing`, `color`, and `text-align`. |
| **Size & Spacing** | `width`, `max-width`, `gap`, `border-radius`, `padding` (T/R/B/L), and `margin` (T/R/B/L) with Figma-style drag scrubbing and `↑`/`↓` (`Shift` × 10). |
| **Copy (`Text` & `HTML`)** | Plain-text editing for simple text, automatic **`HTML | Text`** mode for rich paragraphs containing `<span>`, `<strong>`, or `<a>` children, plus double-click inline editing on the page. |
| **Design Tokens (`:root`)** | Scans and filters `:root` CSS custom properties with color pickers and instant global preview. |
| **Publish Handoff** | Generates a clean Markdown diff prompt (with selectors, Tailwind/CSS classes, DOM path, and optional GitHub repository) or structured JSON. |

---

## Example Patch Output

```markdown
# LiveDesign Patch Request

Apply the exact visual, token, and copy adjustments below to the source codebase
(prefer existing CSS variables, Tailwind classes, or component styles instead of
inline styles). Do not redesign or modify unrelated elements. When done,
summarize the diff and prepare a PR.

- **Page:** https://example.com/
- **Repository:** https://github.com/owner/repo
- **Viewport:** 1440x900
- **Total edits:** 2

## Design Tokens (`:root`)

```diff
- --accent-color: #3b82f6;
+ --accent-color: #2563eb;
```

## Element Adjustments

### 1. `header.hero > h1.hero-title`
- **Classes:** `hero-title text-5xl tracking-tight`

```diff
- font-size: 48px;
+ font-size: 56px;
- line-height: 54px;
+ line-height: 60px;
```
```

---

## Quick Start

### 1. Clone & Build

```bash
git clone https://github.com/gabriellmrosa/live-design.git
cd live-design
npm install
npm run build
```

### 2. Load in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select the generated `dist/` folder
4. Open any webpage and click the **LiveDesign** icon (or press `Alt + D`)

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + D` | Toggle / minimize LiveDesign panel |
| `Esc` | Pause inspect mode (or close Publish modal) |
| `Alt` / `Cmd` + `Click` | Deep-select inner `<span>` inside styled paragraphs |
| `Double-click` | Edit copy inline directly on the page |
| `↑` / `↓` (`Shift` + `↑`/`↓`) | Step numeric fields by 1 (`10` with Shift) |

---

## Scripts

```bash
npm run dev          # watch build for content script
npm run build        # production build to dist/
npm run typecheck    # TypeScript type checking
```

---

## Privacy & Permissions

LiveDesign runs **100% locally** in your browser — no backend, no telemetry, no external requests.

- `activeTab` & `scripting` — inject the floating inspector only on the tab where you explicitly activate it.
- `storage` — remember your optional GitHub repository URL per domain in `chrome.storage.local`.

---

<p align="center">
  Built with Manifest V3, React 19, TypeScript, and Vite.
</p>
