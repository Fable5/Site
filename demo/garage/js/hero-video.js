(() => {
  "use strict";

  const videos = document.querySelectorAll("video[data-src]");
  if (!videos.length) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const wideScreen = window.matchMedia("(min-width: 1100px)");
  const states = new Map(Array.from(videos, (video) => [video, { visible: false, unavailable: false }]));

  function showPoster(video) {
    if (!video.hasAttribute("src")) return;
    video.removeAttribute("src");
    video.load();
  }

  function syncPlayback(video) {
    const { visible, unavailable } = states.get(video);
    if (reducedMotion.matches || unavailable) {
      showPoster(video);
    } else if (visible && !document.hidden) {
      if (!video.hasAttribute("src")) {
        const { src, srcHd } = video.dataset;
        video.src = wideScreen.matches && srcHd ? srcHd : src;
      }
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  function syncAll() {
    videos.forEach(syncPlayback);
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      states.get(target).visible = isIntersecting;
      syncPlayback(target);
    }
  });

  videos.forEach((video) => {
    video.addEventListener("error", () => {
      states.get(video).unavailable = true;
      syncPlayback(video);
    });
    observer.observe(video);
  });

  document.addEventListener("visibilitychange", syncAll);
  reducedMotion.addEventListener("change", syncAll);
})();
