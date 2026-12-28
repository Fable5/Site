(() => {
  const viewer = document.querySelector('.work-viewer');
  if (typeof viewer?.showModal !== 'function') return;
  const image = viewer.querySelector('img');
  const caption = viewer.querySelector('[role="status"]');
  let frames;
  let index;

  function show(next) {
    index = (next + frames.length) % frames.length;
    const frame = frames[index];
    image.alt = frame.alt || frame.textContent;
    image.src = frame.href || frame.src;
    caption.textContent = `${index + 1} / ${frames.length} · ${image.alt}`;
  }

  for (const link of document.querySelectorAll('.work-cover, #garage-bot .demo-link')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      frames = link.closest('article').querySelectorAll('.work-cover img, [hidden] a');
      show(0);
      viewer.showModal();
    });
  }

  viewer.addEventListener('click', event => {
    const button = event.target.closest('[data-step]');
    if (button) show(index + Number(button.dataset.step));
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(index - 1);
    if (event.key === 'ArrowRight') show(index + 1);
  });

  let start;
  viewer.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  viewer.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(45, Math.abs(end.clientY - start.clientY) * 1.5)) {
      show(index + (dx < 0 ? 1 : -1));
    }
    start = null;
  });
})();
