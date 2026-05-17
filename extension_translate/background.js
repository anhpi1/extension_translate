const LOG = (...args) => console.log('[ST-BG]', ...args);
const ERR = (...args) => console.error('[ST-BG]', ...args);

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'translate') {
    LOG('Translate request received, text length:', request.text?.length, 'lang:', request.targetLang);
    translateText(request.text, request.targetLang || 'vi')
      .then(result => {
        LOG('Translate success, result length:', result.translatedText?.length);
        sendResponse(result);
      })
      .catch(error => {
        ERR('Translate failed:', error.message);
        sendResponse({ error: error.message });
      });
    return true;
  }
});

async function translateText(text, targetLang) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
  LOG('Fetching:', url.replace(encodeURIComponent(text), '[...]'));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  const response = await fetch(url, {
    signal: controller.signal
  });
  clearTimeout(timeout);

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    ERR('API HTTP error:', response.status, body.slice(0, 100));
    throw new Error(`HTTP ${response.status}: ${body.slice(0, 100)}`);
  }

  const data = await response.json();
  if (!data || !data[0]) {
    ERR('Unexpected API response:', JSON.stringify(data).slice(0, 100));
    throw new Error('Unexpected API response format');
  }
  const translatedText = data[0].map(s => s[0]).filter(Boolean).join('');
  if (!translatedText) {
    ERR('Empty translation from API');
    throw new Error('Empty response');
  }

  return { translatedText };
}