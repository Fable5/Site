'use strict';

function initSiteHeader() {
  const header = document.querySelector('.site-top');
  if (!header) return;

  const services = document.querySelector('#services');
  const threshold = 8;
  let previousY = Math.max(0, window.scrollY);

  function updateHeader() {
    if (services) {
      const { top, bottom } = services.getBoundingClientRect();
      const headerEdge = header.offsetHeight;
      const overServices = top < headerEdge && bottom > headerEdge;
      if (header.inert !== overServices) header.inert = overServices;
    }

    const scrollY = Math.max(0, window.scrollY);
    const distance = scrollY - previousY;
    if (scrollY > threshold && Math.abs(distance) < threshold) return;

    header.classList.toggle('is-scroll-hidden', scrollY > threshold && distance > 0);
    previousY = scrollY;
  }

  window.addEventListener('scroll', updateHeader, { passive: true });
  if (services) {
    const resizeObserver = new ResizeObserver(updateHeader);
    resizeObserver.observe(header);
    resizeObserver.observe(services);
  }
  updateHeader();
}

initSiteHeader();
