# Shift+Translate Chrome Extension — Design Spec

## Overview

Chrome extension (Manifest V3) that translates highlighted text on Shift+select. Uses LibreTranslate public API. Minimal tooltip popup near selection with original and translated text, each with copy button.

## Architecture

```
extension_translate/
├── manifest.json               # MV3, permissions: activeTab, storage, scripting
├── background.js               # Service worker — LibreTranslate API calls
├── content_script.js           # Injected — Shift detection, selection capture, tooltip render
├── popup.html                  # Tooltip overlay template
├── popup.css                   # Tooltip styling
├── options.html                # Settings page
├── options.js                  # Settings logic
└── icons/                      # Extension icons
```

## Data Flow

1. User holds Shift, selects text, releases mouse
2. `content_script.js` captures selected text + cursor position
3. Content script sends `{action: "translate", text: "..."}` to `background.js` via `chrome.runtime.sendMessage`
4. `background.js` calls `POST /translate` on LibreTranslate public instance
   - Payload: `{q: text, source: "auto", target: "vi"}`
   - Response: `{translatedText: "..."}`
5. Translation returned to content script
6. Content script renders tooltip overlay positioned near selection with arrow
7. Tooltip auto-dismisses after 5s (configurable). Dismisses sooner on Escape or outside click

## LibreTranslate API Details

- **Endpoint:** `https://libretranslate.com/translate` (or fallback public instance)
- **Method:** POST
- **Headers:** `Content-Type: application/json`
- **Body:** `{"q": "<selected text>", "source": "auto", "target": "vi"}`
- **Response:** `{"translatedText": "<translated text>"}`
- **Error handling:** Show "Translation failed" in tooltip on error. Timeout after 5s.

## Tooltip UI

```
┌─────────────────────────────┐
│  EN  "Hello world"       📋 │
│  VI  "Xin chào thế giới" 📋 │
└─────────────────────────────┘
    ▼
   (arrow pointing at selection)
```

- Absolute positioned near text selection (above or below based on viewport)
- Max-width 350px, rounded corners, subtle shadow
- Loading state: centered spinner before response
- Error state: "Translation failed" message
- Each copy button copies respective text and shows brief "Copied!" feedback
- Auto-dismiss after configurable seconds (default 5)
- Dismiss on Escape or click outside

## Settings (options page)

- **Auto-dismiss timer:** number input (1-30 seconds)
- **Target language:** dropdown (default: Vietnamese / vi)
- LibreTranslate instance URL: advanced setting (default: `https://libretranslate.com`)
- **Save** button with confirmation

## Permissions

- `activeTab` — inject content script and access page content when user triggers
- `storage` — persist user settings
- `host_permissions` — `https://libretranslate.com/*` (or configured instance)

## Edge Cases

- **Empty selection:** no-op, don't show tooltip
- **Shift held without selection:** no-op
- **Very long text (>500 chars):** truncate display, translate full text, copy full text
- **Selection across elements (multi-node):** use `window.getSelection().toString()` which normalizes
- **Rapid successive translations:** debounce 300ms, cancel previous pending request
- **No internet / API down:** tooltip shows "Translation failed. Check connection."
- **Iframe content:** translate inline content, not iframe-hosted external pages
- **Input fields / textareas:** only translate selected text inside, not surrounding content

## Implementation Order

1. Scaffold extension: manifest.json, icons, folder structure
2. Background service worker with LibreTranslate API caller
3. Content script: Shift detection + text capture + debounce
4. Content script: tooltip render (HTML + CSS injection)
5. Copy button functionality + clipboard API
6. Auto-dismiss timer + manual dismiss (Escape + click-outside)
7. Settings page (options.html + options.js)
8. Error / loading / empty states
9. Testing on real pages
10. Packaging

## Future (Out of Scope)

- Text-to-speech for translated text
- Language swap (translate both ways)
- Phrasebook / history
- Offline translation via WASM
- Right-click context menu integration