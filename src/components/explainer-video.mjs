export function initExplainerVideo(trigger, dialog) {
  const video = dialog.querySelector('video');
  const closeButton = dialog.querySelector('.explainer-close');
  const error = dialog.querySelector('.explainer-error');
  if (!video || !closeButton || !error || typeof dialog.showModal !== 'function') return;

  const page = dialog.ownerDocument.documentElement;
  let previousOverflow;
  let opened = false;

  trigger.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return;
    event.preventDefault();
    if (dialog.open) return;
    previousOverflow = page.style.overflow;
    dialog.showModal();
    opened = true;
    page.style.overflow = 'hidden';
    error.hidden = true;
    video.src = video.dataset.src;
    // Playback can be blocked by browser preferences; native controls remain available.
    video.play().catch(() => {});
  });

  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!opened) return;
    opened = false;
    video.pause();
    video.removeAttribute('src');
    video.load();
    page.style.overflow = previousOverflow;
    trigger.focus({ preventScroll: true });
  });
  video.addEventListener('error', () => {
    if (dialog.open) error.hidden = false;
  });
}
