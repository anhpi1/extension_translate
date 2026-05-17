let shiftHeld = false;
let translateTimeout = null;
let currentPopup = null;
let lastSelectionText = '';
const LOG = (...args) => console.log('[ST]', ...args);
const ERR = (...args) => console.error('[ST]', ...args);

// Use capture phase to intercept before page handlers
document.addEventListener('keydown', (e) => {
  if (e.key === 'Shift') {
    shiftHeld = true;
    LOG('Shift DOWN');
  }
}, true);

document.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') {
    shiftHeld = false;
    lastSelectionText = '';
    LOG('Shift UP');
  }
}, true);

// Primary: capture-phase mouseup — fires instantly on most sites
document.addEventListener('mouseup', (e) => {
  if (!shiftHeld) return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return;
  const text = sel.toString().trim();
  if (!text) return;
  lastSelectionText = text;
  clearTimeout(translateTimeout);
  LOG('Selection via mouseup:', text.slice(0, 50));
  const rect = sel.getRangeAt(0).getBoundingClientRect();
  requestTranslation(text, {
    top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY,
    left: rect.left + window.scrollX, right: rect.right + window.scrollX,
    width: rect.width, height: rect.height
  });
}, true);

// Fallback: selectionchange — works when site blocks mouseup
// Skip caret/insertion changes — only handle actual text ranges
document.addEventListener('selectionchange', () => {
  if (!shiftHeld) return;

  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.type !== 'Range') return;

  const text = selection.toString().trim();
  if (!text || text === lastSelectionText) return;
  lastSelectionText = text;
  LOG('Selection detected:', text.slice(0, 50) + (text.length > 50 ? '...' : ''));

  clearTimeout(translateTimeout);

  translateTimeout = setTimeout(() => {
    if (!selection.rangeCount || !selection.getRangeAt(0)) {
      ERR('No valid range at timeout');
      return;
    }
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
    LOG('Requesting translation, text length:', text.length);
    requestTranslation(text, position);
  }, 300);
}, true);

function requestTranslation(text, position) {
  removePopup();
  showLoading(position);

  getTargetLang().then((targetLang) => {
    LOG('Sending to background, targetLang:', targetLang);
    try {
      chrome.runtime.sendMessage(
        { action: 'translate', text, targetLang },
        (response) => {
          removePopup();
          if (chrome.runtime.lastError) {
            ERR('Runtime error:', chrome.runtime.lastError.message);
            showError(position, chrome.runtime.lastError.message);
          } else if (!response) {
            ERR('No response from background');
            showError(position, 'No response');
          } else if (response.error) {
            ERR('Translation error:', response.error);
            showError(position, response.error);
          } else {
            LOG('Translation success:', response.translatedText?.slice(0, 50));
            showTranslation(text, response.translatedText, position);
          }
        }
      );
    } catch (e) {
      ERR('sendMessage threw:', e.message);
      removePopup();
    }
  }).catch(() => {
    removePopup();
  });
}

async function getTargetLang() {
  try {
    if (chrome.storage?.sync) {
      const result = await chrome.storage.sync.get({ targetLang: 'vi' });
      return result.targetLang || 'vi';
    }
  } catch (e) {
    ERR('Storage error:', e.message);
  }
  return 'vi';
}

async function getDismissSeconds() {
  try {
    if (chrome.storage?.sync) {
      const result = await chrome.storage.sync.get({ dismissSeconds: 5 });
      return result.dismissSeconds || 5;
    }
  } catch (e) {
    ERR('Storage error:', e.message);
  }
  return 5;
}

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
      <span class="st-error">${escapeHtml(errorMsg || 'Translation failed')}</span>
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
  const viewportHeight = window.innerHeight;
  const scrollY = window.scrollY;
  const selectionCenterX = position.left + position.width / 2;

  const popupHeight = tooltip.offsetHeight || 100;
  const spaceBelow = viewportHeight - (position.bottom - scrollY);
  const spaceAbove = position.top - scrollY;

  let top;
  if (spaceBelow >= popupHeight + 10 || spaceBelow >= spaceAbove) {
    top = position.bottom + 8;
  } else {
    top = position.top - popupHeight - 8;
  }
  tooltip.style.top = top + 'px';

  const tooltipWidth = tooltip.offsetWidth || 300;
  let left = selectionCenterX - tooltipWidth / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - tooltipWidth - 8));
  tooltip.style.left = left + 'px';

  const arrow = tooltip.querySelector('.st-arrow');
  if (arrow) {
    const above = spaceBelow >= popupHeight + 10 || spaceBelow >= spaceAbove;
    arrow.className = `st-arrow ${above ? 'st-arrow-up' : 'st-arrow-down'}`;
    const arrowLeft = selectionCenterX - left;
    arrow.style.left = Math.max(8, Math.min(arrowLeft, tooltipWidth - 14)) + 'px';
  }
}

function scheduleDismiss(position) {
  getDismissSeconds().then((seconds) => {
    const ms = (seconds || 5) * 1000;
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