const status = document.getElementById('copy-status');
for (const button of document.querySelectorAll('[data-copy]')) {
  if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') break;
  button.hidden = false;
  let reset;
  button.addEventListener('click', async () => {
    const block = document.getElementById(button.dataset.copy);
    if (!block) return;
    clearTimeout(reset);
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(block.textContent);
      button.textContent = 'Copied';
      status.textContent = 'Commands copied to the clipboard.';
    } catch {
      button.textContent = 'Not copied';
      status.textContent = 'Clipboard unavailable. Select the commands and copy them manually.';
      block.closest('pre').focus();
    }
    reset = setTimeout(() => { button.textContent = 'Copy'; }, 2200);
  });
}
