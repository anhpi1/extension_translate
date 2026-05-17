# Shift+Translate Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Chrome extension that translates selected text on Shift+highlight via LibreTranslate API, showing tooltip popup with copy buttons.

**Architecture:** Manifest V3 extension with content script (Shift+selection detection, tooltip render) and background service worker (LibreTranslate API proxy). Settings page for user config.

**Tech Stack:** Vanilla JS, Chrome Extension APIs (MV3), LibreTranslate REST API, CSS

---

### Task 1: Scaffold Extension Structure

**Files:**
- Create: `extension_translate/manifest.json`
- Create: `extension_translate/icons/` (placeholder)

- [ ] **Step 1: Create manifest.json**

```json
{
  "manifest_version": 3,
  "name": "Shift Translate",
  "version": "1.0.0",
  "description": "Hold Shift + select text to translate to Vietnamese",
  "permissions": ["activeTab", "storage"],
  "host_permissions": ["https://libretranslate.com/*"],
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content_script.js"],
      "run_at": "document_end"
    }
  ],
  "action": {
    "default_title": "Shift Translate",
    "default_popup": ""
  },
  "options_ui": {
    "page": "options.html",
    "open_in_tab": false
  },
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  }
}
```

- [ ] **Step 2: Create icons directory**

Run: `mkdir -p extension_translate/icons`

- [ ] **Step 3: Create placeholder SVG icons**

Create `extension_translate/icons/icon16.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
  <rect width="16" height="16" rx="3" fill="#4a90d9"/>
  <text x="8" y="12" text-anchor="middle" font-size="10" fill="white" font-family="sans-serif">T</text>
</svg>
```

Create `extension_translate/icons/icon48.svg` (same, size 48):

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
  <rect width="48" height="48" rx="8" fill="#4a90d9"/>
  <text x="24" y="34" text-anchor="middle" font-size="28" fill="white" font-family="sans-serif">T</text>
</svg>
```

---

### Task 2: Background Service Worker (LibreTranslate API)

**Files:**
- Create: `extension_translate/background.js`

- [ ] **Step 1: Create background.js**

```javascript
const DEFAULT_INSTANCE = 'https://libretranslate.com';

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'translate') {
    translateText(request.text, request.targetLang || 'vi')
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true; // Keep channel open for async response
  }
});

async function translateText(text, targetLang) {
  const result = await chrome.storage.sync.get({
    instanceUrl: DEFAULT_INSTANCE
  });

  const url = `${result.instanceUrl.replace(/\/$/, '')}/translate`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      q: text,
      source: 'auto',
      target: targetLang
    })
  });

  if (!response.ok) {
    throw new Error(`LibreTranslate error: ${response.status}`);
  }

  const data = await response.json();
  return { translatedText: data.translatedText };
}
```

---

### Task 3: Content Script — Shift+Selection Detection

**Files:**
- Create: `extension_translate/content_script.js`

- [ ] **Step 1: Create content script with Shift detection + debounce**

```javascript
let shiftHeld = false;
let translateTimeout = null;
let currentPopup = null;

document.addEventListener('keydown', (e) => {
  if (e.key === 'Shift') {
    shiftHeld = true;
  }
});

document.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') {
    shiftHeld = false;
  }
});

document.addEventListener('mouseup', (e) => {
  if (!shiftHeld) return;

  // Clear any pending dismiss
  clearTimeout(translateTimeout);

  const selection = window.getSelection();
  const text = selection.toString().trim();

  if (!text) return;

  // Debounce: cancel if user makes another selection within 300ms
  if (translateTimeout) {
    clearTimeout(translateTimeout);
  }

  translateTimeout = setTimeout(() => {
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const position = {
      top: rect.top + window.scrollY,
      bottom: rect.bottom + window.scrollY,
      left: rect.left + window.scrollX,
      right: rect.right + window.scrollX,
      width: rect.width,
      height: rect.height
    };

    requestTranslation(text, position);
  }, 300);
});

function requestTranslation(text, position) {
  removePopup();

  showLoading(position);

  chrome.runtime.sendMessage(
    { action: 'translate', text, targetLang: 'vi' },
    (response) => {
      removePopup();
      if (response.error) {
        showError(position, response.error);
      } else {
        showTranslation(text, response.translatedText, position);
      }
    }
  );
}
```

---

### Task 4: Content Script — Tooltip Render

**Files:**
- Modify: `extension_translate/content_script.js`

- [ ] **Step 1: Add tooltip HTML/CSS injection functions**

```javascript
function showLoading(position) {
  const tooltip = document.createElement('div');
  tooltip.id = 'shift-translate-popup';
  tooltip.innerHTML = `
    <div class="st-loading">
      <div class="st-spinner"></div>
    </div>
  `;
  applyTooltipStyles(tooltip, position);
  document.body.appendChild(tooltip);
  positionTooltip(tooltip, position);
}

function showTranslation(originalText, translatedText, position) {
  const tooltip = document.createElement('div');
  tooltip.id = 'shift-translate-popup';

  const escapedOriginal = escapeHtml(originalText);
  const escapedTranslated = escapeHtml(translatedText);

  tooltip.innerHTML = `
    <div class="st-row">
      <span class="st-lang">EN</span>
      <span class="st-text">${escapedOriginal}</span>
      <button class="st-copy" data-copy="${escapedOriginal}">📋</button>
    </div>
    <div class="st-divider"></div>
    <div class="st-row">
      <span class="st-lang">VI</span>
      <span class="st-text">${escapedTranslated}</span>
      <button class="st-copy" data-copy="${escapedTranslated}">📋</button>
    </div>
    <div class="st-arrow"></div>
  `;

  applyTooltipStyles(tooltip, position);

  // Copy button handlers
  tooltip.querySelectorAll('.st-copy').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(btn.dataset.copy);
      btn.textContent = '✓';
      setTimeout(() => { btn.textContent = '📋'; }, 1500);
    });
  });

  document.body.appendChild(tooltip);
  positionTooltip(tooltip, position);
  scheduleDismiss(position);
}

function showError(position, errorMsg) {
  const tooltip = document.createElement('div');
  tooltip.id = 'shift-translate-popup';
  tooltip.innerHTML = `
    <div class="st-row">
      <span class="st-error">Translation failed</span>
    </div>
    <div class="st-arrow"></div>
  `;
  applyTooltipStyles(tooltip, position);
  document.body.appendChild(tooltip);
  positionTooltip(tooltip, position);
  scheduleDismiss(position);
}

function removePopup() {
  const existing = document.getElementById('shift-translate-popup');
  if (existing) existing.remove();
  currentPopup = null;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
```

- [ ] **Step 2: Add CSS injection**

```javascript
const POPUP_STYLES = `
  #shift-translate-popup {
    position: absolute;
    z-index: 2147483647;
    background: #ffffff;
    border: 1px solid #e0e0e0;
    border-radius: 8px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.15);
    padding: 10px 14px;
    max-width: 350px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 13px;
    line-height: 1.4;
    color: #222;
    pointer-events: auto;
  }

  #shift-translate-popup .st-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 3px 0;
  }

  #shift-translate-popup .st-lang {
    font-size: 10px;
    font-weight: 600;
    color: #888;
    text-transform: uppercase;
    min-width: 22px;
    padding-top: 2px;
  }

  #shift-translate-popup .st-text {
    flex: 1;
    word-break: break-word;
  }

  #shift-translate-popup .st-copy {
    background: none;
    border: 1px solid #e0e0e0;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
    padding: 2px 6px;
    flex-shrink: 0;
    line-height: 1;
  }

  #shift-translate-popup .st-copy:hover {
    background: #f5f5f5;
  }

  #shift-translate-popup .st-divider {
    height: 1px;
    background: #eee;
    margin: 4px 0;
  }

  #shift-translate-popup .st-arrow {
    position: absolute;
    width: 0;
    height: 0;
    border-left: 6px solid transparent;
    border-right: 6px solid transparent;
  }

  #shift-translate-popup .st-arrow-up {
    border-bottom: 6px solid #ffffff;
    top: -6px;
  }

  #shift-translate-popup .st-arrow-down {
    border-top: 6px solid #ffffff;
    bottom: -6px;
  }

  #shift-translate-popup .st-loading {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px;
  }

  #shift-translate-popup .st-spinner {
    width: 20px;
    height: 20px;
    border: 2px solid #e0e0e0;
    border-top-color: #4a90d9;
    border-radius: 50%;
    animation: st-spin 0.6s linear infinite;
  }

  @keyframes st-spin {
    to { transform: rotate(360deg); }
  }

  #shift-translate-popup .st-error {
    color: #d32f2f;
    font-size: 12px;
  }
`;

function injectStyles() {
  if (!document.getElementById('shift-translate-styles')) {
    const style = document.createElement('style');
    style.id = 'shift-translate-styles';
    style.textContent = POPUP_STYLES;
    document.head.appendChild(style);
  }
}

function applyTooltipStyles(tooltip, position) {
  injectStyles();
}

function positionTooltip(tooltip, position) {
  const arrow = tooltip.querySelector('.st-arrow');
  const viewportHeight = window.innerHeight;
  const scrollY = window.scrollY;
  const selectionCenterX = position.left + position.width / 2;
  const below = position.bottom + 10; // position below selection

  // Place below selection if space, otherwise above
  const popupHeight = tooltip.offsetHeight || 100;
  const spaceBelow = viewportHeight - (position.bottom - scrollY);
  const spaceAbove = position.top - scrollY;

  let top, arrowClass;

  if (spaceBelow >= popupHeight + 10 || spaceBelow >= spaceAbove) {
    top = position.bottom + 8;
    arrowClass = 'st-arrow-up';
  } else {
    top = position.top - popupHeight - 8;
    arrowClass = 'st-arrow-down';
  }

  tooltip.style.top = top + 'px';

  // Center arrow on selection, keep tooltip in viewport
  const tooltipWidth = tooltip.offsetWidth || 300;
  let left = selectionCenterX - tooltipWidth / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - tooltipWidth - 8));
  tooltip.style.left = left + 'px';

  // Position arrow relative to tooltip
  const arrowLeft = selectionCenterX - left;
  arrow.className = `st-arrow ${arrowClass}`;
  arrow.style.left = Math.max(8, Math.min(arrowLeft, tooltipWidth - 14)) + 'px';
}
```

---

### Task 5: Auto-Dismiss + Manual Dismiss

**Files:**
- Modify: `extension_translate/content_script.js`

- [ ] **Step 1: Add dismiss logic**

```javascript
function scheduleDismiss(position) {
  chrome.storage.sync.get({ dismissSeconds: 5 }, (result) => {
    const ms = (result.dismissSeconds || 5) * 1000;
    currentPopup = setTimeout(() => {
      removePopup();
    }, ms);
  });

  // Click outside dismiss
  const dismissHandler = (e) => {
    const popup = document.getElementById('shift-translate-popup');
    if (popup && !popup.contains(e.target)) {
      removePopup();
      document.removeEventListener('mousedown', dismissHandler, true);
    }
  };

  // Small delay so the mouseup that triggered translation doesn't immediately close it
  setTimeout(() => {
    document.addEventListener('mousedown', dismissHandler, true);
  }, 100);

  // Escape key dismiss
  const escapeHandler = (e) => {
    if (e.key === 'Escape') {
      removePopup();
      document.removeEventListener('keydown', escapeHandler);
    }
  };
  document.addEventListener('keydown', escapeHandler);
}
```

- [ ] **Step 2: Wire dismiss into translation flow**

Update `requestTranslation` to schedule dismiss on success:

In the `showTranslation` and `showError` calls, `scheduleDismiss(position)` is already called at the end of those functions. Verify the flow:

- `showLoading` — no dismiss (short-lived, replaced by response)
- `showTranslation` — calls `scheduleDismiss(position)`
- `showError` — calls `scheduleDismiss(position)`

---

### Task 6: Settings Page

**Files:**
- Create: `extension_translate/options.html`
- Create: `extension_translate/options.js`

- [ ] **Step 1: Create options.html**

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Shift Translate Settings</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
      max-width: 400px;
      margin: 0 auto;
      color: #333;
    }
    h1 { font-size: 18px; margin-bottom: 20px; }
    .field { margin-bottom: 16px; }
    label { display: block; font-weight: 600; font-size: 13px; margin-bottom: 4px; }
    input, select {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ccc;
      border-radius: 4px;
      font-size: 14px;
      box-sizing: border-box;
    }
    button {
      background: #4a90d9;
      color: white;
      border: none;
      padding: 8px 20px;
      border-radius: 4px;
      font-size: 14px;
      cursor: pointer;
    }
    button:hover { background: #357abd; }
    #status {
      margin-top: 12px;
      font-size: 13px;
      color: #2e7d32;
    }
  </style>
</head>
<body>
  <h1>Shift Translate Settings</h1>

  <div class="field">
    <label for="dismissSeconds">Auto-dismiss (seconds)</label>
    <input type="number" id="dismissSeconds" min="1" max="30" value="5">
  </div>

  <div class="field">
    <label for="targetLang">Target language</label>
    <select id="targetLang">
      <option value="vi">Vietnamese (VI)</option>
      <option value="en">English (EN)</option>
      <option value="ja">Japanese (JA)</option>
      <option value="ko">Korean (KO)</option>
      <option value="zh">Chinese (ZH)</option>
      <option value="fr">French (FR)</option>
      <option value="de">German (DE)</option>
      <option value="es">Spanish (ES)</option>
    </select>
  </div>

  <div class="field">
    <label for="instanceUrl">LibreTranslate instance URL</label>
    <input type="url" id="instanceUrl" value="https://libretranslate.com">
  </div>

  <button id="saveBtn">Save</button>
  <div id="status"></div>

  <script src="options.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create options.js**

```javascript
const defaults = {
  dismissSeconds: 5,
  targetLang: 'vi',
  instanceUrl: 'https://libretranslate.com'
};

document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.sync.get(defaults, (items) => {
    document.getElementById('dismissSeconds').value = items.dismissSeconds;
    document.getElementById('targetLang').value = items.targetLang;
    document.getElementById('instanceUrl').value = items.instanceUrl;
  });
});

document.getElementById('saveBtn').addEventListener('click', () => {
  const dismissSeconds = parseInt(document.getElementById('dismissSeconds').value, 10);
  const targetLang = document.getElementById('targetLang').value;
  const instanceUrl = document.getElementById('instanceUrl').value;

  chrome.storage.sync.set({ dismissSeconds, targetLang, instanceUrl }, () => {
    const status = document.getElementById('status');
    status.textContent = 'Settings saved!';
    setTimeout(() => { status.textContent = ''; }, 2000);
  });
});
```

- [ ] **Step 3: Update background.js to use configurable targetLang**

Update background.js message handler to accept and forward `targetLang` from content script:

```javascript
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'translate') {
    translateText(request.text, request.targetLang || 'vi')
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }
});
```

Update content_script.js `requestTranslation` to read targetLang from storage:

```javascript
function requestTranslation(text, position) {
  removePopup();
  showLoading(position);

  chrome.storage.sync.get({ targetLang: 'vi' }, (result) => {
    chrome.runtime.sendMessage(
      { action: 'translate', text, targetLang: result.targetLang },
      (response) => {
        removePopup();
        if (response.error) {
          showError(position, response.error);
        } else {
          showTranslation(text, response.translatedText, position);
        }
      }
    );
  });
}
```

---

### Task 7: Integration — Ensure All Parts Work Together

**Files:**
- Verify: `extension_translate/manifest.json`
- Verify: `extension_translate/background.js`
- Verify: `extension_translate/content_script.js`

- [ ] **Step 1: Verify manifest.json has correct script references**

Ensure `content_scripts[0].js` points to `content_script.js`, `background.service_worker` points to `background.js`.

- [ ] **Step 2: Verify no cross-origin issues**

LibreTranslate API calls from background service worker (extension context, not page context) — no CORS issues. Confirm `host_permissions` in manifest covers the LibreTranslate domain.

- [ ] **Step 3: Verify message passing**

Content script `chrome.runtime.sendMessage` → background `chrome.runtime.onMessage.addListener` — confirm `return true` is used for async response.

---

### Task 8: Package for Chrome Web Store (Optional)

- [ ] **Step 1: Create 128x128 PNG icon**

Generate from SVG or placeholder.

- [ ] **Step 2: Create ZIP for upload**

```bash
cd extension_translate && zip -r ../shift-translate.zip * -x "*.svg"
```

---

## Self-Review

1. **Spec coverage:** All spec requirements covered — Shift detection (Task 3), LibreTranslate API (Task 2), tooltip with copy buttons (Task 4), auto-dismiss (Task 5), settings (Task 6), error states (Task 4), loading state (Task 4).
2. **Placeholder scan:** No TBDs, no TODOs, all code blocks complete.
3. **Type consistency:** `chrome.runtime.sendMessage` payload format consistent between content script and background. Storage keys match between options.js and content_script.js.
4. **Dependencies:** Tasks are ordered sequentially — each builds on prior tasks.