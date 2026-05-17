const defaults = {
  dismissSeconds: 5,
  targetLang: 'vi'
};

document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.sync.get(defaults, (items) => {
    document.getElementById('dismissSeconds').value = items.dismissSeconds;
    document.getElementById('targetLang').value = items.targetLang;
  });
});

document.getElementById('saveBtn').addEventListener('click', () => {
  const dismissSeconds = parseInt(document.getElementById('dismissSeconds').value, 10);
  const targetLang = document.getElementById('targetLang').value;

  chrome.storage.sync.set({ dismissSeconds, targetLang }, () => {
    const status = document.getElementById('status');
    status.textContent = 'Settings saved!';
    setTimeout(() => { status.textContent = ''; }, 2000);
  });
});