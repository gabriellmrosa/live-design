# Chrome Web Store Listing — LiveDesign

> Last Updated: 2026-12-03

## Store Listing

**Extension Name** [REQUIRED]
LiveDesign

**Short Description** [REQUIRED]
Floating visual inspector to tweak live website tokens, typography, spacing, and copy, then export a structured patch for PRs.

**Detailed Description** [REQUIRED]
Iterate visually on any live website without leaving your browser, then export a clean, structured patch ready for your coding assistant to turn into a pull request.

Key features:
- Floating, draggable inspector panel that overlays the page without changing your viewport width, and collapses into a compact pill with Alt + D.
- Live typography controls for font size, weight, line height, letter spacing, color, and alignment.
- Dimension and spacing controls for width, max-width, gap, border radius, padding, and margin, with keyboard stepping and drag scrubbing.
- Inline copy editing directly on the page (double-click) and a rich HTML/Text editor that preserves styled spans and links inside paragraphs.
- Global design tokens panel to browse, filter, and preview CSS custom properties in real time.
- Change history with per-edit undo, one-click reset, and a Publish modal that exports a structured Markdown diff prompt or JSON payload.

How to use:
1. Open any website (production, staging, or localhost) and click the LiveDesign icon or press Alt + D.
2. Click any element on the page to inspect and adjust its typography, spacing, size, or copy.
3. Open the Tokens tab to iterate on global CSS variables across the page.
4. Click Publish to copy a clean patch ready to paste into your preferred AI coding assistant or IDE.

Privacy:
LiveDesign runs 100% locally in your browser. It only activates on the active tab when you click the extension icon or use the keyboard shortcut, and never sends page content or user data to external servers.

Support & feedback:
https://github.com/gabriellmrosa/live-design/issues

**Category** [REQUIRED]
Developer Tools

**Single Purpose** [REQUIRED]
Inspect and visually adjust CSS variables, typography, spacing, dimensions, and copy on the active webpage and export the resulting edits as a structured patch.

**Primary Language** [REQUIRED]
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `public/icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ✅ Ready | `store-assets/screenshot-1-design.jpg` |
| Screenshot 2 [RECOMMENDED] | 1280×800 | ✅ Ready | `store-assets/screenshot-2-tokens.jpg` |
| Screenshot 3 [RECOMMENDED] | 1280×800 | ✅ Ready | `store-assets/screenshot-3-publish.jpg` |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |

### Screenshot Notes
- **Screenshot 1:** LiveDesign floating panel open over a real website showing element selection overlay, dimensions badge, and Typography/Spacing controls.
- **Screenshot 2:** Tokens tab filtering and editing `:root` CSS color variables live.
- **Screenshot 3:** Publish Patch modal showing the generated Markdown diff ready to copy.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `activeTab` | permissions | Grants temporary access to the currently active tab only when the user explicitly clicks the LiveDesign toolbar icon or presses the Alt+D shortcut, so the user can inspect and preview style or copy edits on that page. |
| `scripting` | permissions | Injects the floating visual inspector UI and element selection overlay into the active tab on user demand. |
| `storage` | permissions | Stores the user's optional GitHub repository URL per hostname locally (`chrome.storage.local`) so it is pre-filled in the Publish modal on repeat visits. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
https://github.com/gabriellmrosa/live-design/blob/main/PRIVACY.md

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]
Gabriel Rosa

**Contact Email** [REQUIRED]
_(fill in your monitored developer email)_

**Support URL / Email** [RECOMMENDED]
https://github.com/gabriellmrosa/live-design/issues

**Homepage URL** [RECOMMENDED]
https://github.com/gabriellmrosa/live-design

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.1.1 | 2026-12-03 | QA hardening: fix double-click inline copy, prevent Tab false diffs, preserve ledger on close, block SVG link navigation, unique selectors, clean URLs, Tailwind 4 @layer/oklch tokens, content-box width, and native dialog top-layer support. | Draft |
| 0.1.0 | 2026-12-03 | Initial release: floating inspector, Design/Tokens/Changes tabs, HTML/Text copy editor, and Publish patch exporter. | Submitted |

## Review Notes

### Known Issues / Limitations
- Restricted browser pages (`chrome://`, Chrome Web Store) cannot be inspected by Chrome security policy.
- Cross-origin stylesheets without CORS headers restrict reading `:root` CSS variables from `document.styleSheets`.
