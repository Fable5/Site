'use strict';

function initGalleryPreview() {
  const dialog = document.querySelector('.gallery-preview');
  if (typeof dialog?.showModal !== 'function') return;

  const title = dialog.querySelector('#gallery-preview-title');
  const media = dialog.querySelector('.gallery-preview-media');
  const count = dialog.querySelector('.gallery-count');
  const zoom = dialog.querySelector('.gallery-zoom');
  const services = document.querySelector('#services');
  let opener;
  let frames;
  let index;
  let start;
  let lastTap;

  function resetZoom() {
    media.classList.remove('is-zoomed');
    media.style.removeProperty('--zoom-width');
    media.scrollTo(0, 0);
    zoom.setAttribute('aria-pressed', 'false');
    lastTap = null;
  }

  function showFrame(next) {
    resetZoom();
    index = (next + frames.length) % frames.length;
    const link = frames[index];
    title.textContent = link.nextElementSibling.textContent.trim();
    count.textContent = `${index + 1} из ${frames.length}`;
    const image = link.querySelector('img').cloneNode();
    image.loading = 'eager';
    image.src = link.href;
    media.replaceChildren(image);
  }

  function toggleZoom(point) {
    if (media.classList.contains('is-zoomed')) {
      resetZoom();
      return;
    }
    const image = media.querySelector('img');
    const rect = image.getBoundingClientRect();
    // Keep the tapped detail in view. The magnifier targets the form on the right.
    const center = frames[index].matches('.booking-preview') ? .64 : .5;
    const x = point ? (point.x - rect.left) / rect.width : center;
    const y = point ? (point.y - rect.top) / rect.height : .5;
    media.style.setProperty('--zoom-width', Math.round(rect.width * 3) + 'px');
    media.classList.add('is-zoomed');
    zoom.setAttribute('aria-pressed', 'true');
    media.scrollTo(image.offsetWidth * x - media.clientWidth / 2, image.offsetHeight * y - media.clientHeight / 2);
  }

  zoom.addEventListener('click', () => toggleZoom());
  for (const button of dialog.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => showFrame(index + Number(button.dataset.step)));
  }
  dialog.addEventListener('keydown', event => {
    if (!zoom.offsetWidth || media.classList.contains('is-zoomed')) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showFrame(index + (event.key === 'ArrowLeft' ? -1 : 1));
  });

  media.addEventListener('pointerdown', event => {
    start = event.isPrimary && event.button === 0 && zoom.offsetWidth ? event : null;
    if (start) media.setPointerCapture(event.pointerId);
  });
  media.addEventListener('pointercancel', () => { start = lastTap = null; });
  media.addEventListener('pointerup', event => {
    if (!start || event.pointerId !== start.pointerId) return;
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;
    start = null;
    if (Math.hypot(dx, dy) > 10) {
      lastTap = null;
      if (!media.classList.contains('is-zoomed') && Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.5)) {
        showFrame(index + (dx < 0 ? 1 : -1));
      }
      return;
    }
    const bounds = media.querySelector('img').getBoundingClientRect();
    if (event.x < bounds.left || event.x > bounds.right || event.y < bounds.top || event.y > bounds.bottom) {
      dialog.close();
      return;
    }
    if (lastTap && event.timeStamp - lastTap.timeStamp < 350 &&
        Math.hypot(event.x - lastTap.x, event.y - lastTap.y) < 28) {
      lastTap = null;
      toggleZoom(event);
    } else {
      lastTap = event;
    }
  });
  window.addEventListener('resize', () => {
    if (dialog.open) resetZoom();
  });

  services.addEventListener('click', event => {
    const link = event.target.closest('.chapter-media');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    event.preventDefault();
    if (!link.closest('.service-chapter[data-state="active"]')) return;

    opener = link;
    frames = [...link.closest('.chapter-gallery').querySelectorAll('.chapter-media')];
    showFrame(frames.indexOf(link));
    dialog.showModal();
  });

  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    if (!dialog.open) opener?.focus({ preventScroll: true });
  });
}

function initSectionReveals() {
  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const section = entry.target.closest('[data-scroll-reveal]');
      // Only rearm below the viewport, so scrolling back up keeps content visible.
      const below = !entry.isIntersecting && entry.boundingClientRect.top >= window.innerHeight;
      if (below) section.classList.remove('is-focus-reveal');
      section.classList.toggle('is-awaiting-reveal', below);
    }
  });

  const initialTarget = window.location.hash.slice(1);
  for (const section of document.querySelectorAll('[data-scroll-reveal]')) {
    const trigger = section.querySelector('[data-reveal-trigger]:not([hidden])') || section;
    if (section.id !== initialTarget && section.getBoundingClientRect().top >= window.innerHeight) {
      section.classList.add('is-awaiting-reveal');
    }
    section.addEventListener('focusin', () => {
      section.classList.add('is-focus-reveal');
      section.classList.remove('is-awaiting-reveal');
    });
    observer.observe(trigger);
  }
}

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

function initServiceStarAttraction(section, reduceMotion) {
  const canvas = section.querySelector('.service-star-trails');
  const context = canvas?.getContext('2d');
  const trailLifetime = 1000;
  const stars = [...section.querySelectorAll('.service-star')].map(element => ({
    element, chapter: element.parentElement.dataset.stars, trail: [],
    left: 0, top: 0, x: 0, y: 0, targetX: 0, targetY: 0,
  }));
  let width = 0;
  let height = 0;
  let cursor = null;
  let frame = 0;
  let lastUpdate = 0;

  function paintTrail(star, now, inMotion) {
    const { trail } = star;
    while (trail.length && now - trail[0].time >= trailLifetime) trail.shift();

    const lastPoint = trail.at(-1);
    if (inMotion && (!lastPoint ||
      (now - lastPoint.time >= 36 && Math.hypot(star.x - lastPoint.x, star.y - lastPoint.y) >= .85))) {
      trail.push({ x: star.x, y: star.y, time: now });
    }

    for (let index = 1; index < trail.length; index++) {
      const start = trail[index - 1];
      const end = trail[index];
      const strength = (1 - (now - end.time) / trailLifetime) ** 1.6;
      context.beginPath();
      context.moveTo(star.left + start.x, star.top + start.y);
      context.lineTo(star.left + end.x, star.top + end.y);
      context.globalAlpha = .18 * strength;
      context.lineWidth = 3 + 4 * strength;
      context.stroke();
      context.globalAlpha = .68 * strength;
      context.lineWidth = .8 + 1.4 * strength;
      context.stroke();
    }
    return trail.length > 0;
  }

  function moveStars(now) {
    frame = 0;
    const elapsed = Math.max(0, Math.min(now - lastUpdate, 64));
    const easing = 1 - Math.exp(-elapsed / 1350);
    lastUpdate = now;
    const reduced = reduceMotion.matches;
    const activeChapter = section.dataset.chapter;
    context?.clearRect(0, 0, width, height);
    let moving = false;

    for (const star of stars) {
      const dx = star.targetX - star.x;
      const dy = star.targetY - star.y;
      const inMotion = !reduced && Math.hypot(dx, dy) > .15;
      if (dx || dy) {
        star.x = inMotion ? star.x + dx * easing : star.targetX;
        star.y = inMotion ? star.y + dy * easing : star.targetY;
        star.element.style.translate = `${star.x.toFixed(2)}px ${star.y.toFixed(2)}px`;
      }
      moving ||= inMotion;
      if (context && !reduced && star.chapter === activeChapter) {
        moving = paintTrail(star, now, inMotion) || moving;
      } else {
        star.trail.length = 0;
      }
    }
    if (moving) frame = requestAnimationFrame(moveStars);
  }

  function updateTargets() {
    const bounds = cursor && section.getBoundingClientRect();
    const x = bounds ? cursor.x - bounds.left : 0;
    const y = bounds ? cursor.y - bounds.top : 0;
    const inside = bounds && x >= 0 && x <= bounds.width && y >= 0 && y <= bounds.height;

    for (const star of stars) {
      const dx = inside ? x - star.left : 0;
      const dy = inside ? y - star.top : 0;
      const distance = Math.hypot(dx, dy);
      const pull = Math.min(.18, 64 / Math.max(1, distance));
      star.element.classList.toggle('is-near', Boolean(inside && distance < 145));
      star.targetX = dx * pull;
      star.targetY = dy * pull;
    }
    if (!frame) {
      lastUpdate = performance.now();
      frame = requestAnimationFrame(moveStars);
    }
  }

  function trackCursor(event) {
    if (event.pointerType !== 'mouse' || reduceMotion.matches) return;
    cursor = { x: event.clientX, y: event.clientY };
    updateTargets();
  }

  function stopTracking() {
    cursor = null;
    updateTargets();
  }

  function resize() {
    width = section.clientWidth;
    height = section.clientHeight;
    if (context) {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.strokeStyle = getComputedStyle(section).getPropertyValue('--accent').trim();
      context.lineCap = 'round';
    }
    for (const star of stars) {
      star.left = star.element.offsetLeft;
      star.top = star.element.offsetTop;
      star.trail.length = 0;
    }
    if (cursor) updateTargets();
  }

  section.addEventListener('pointerenter', trackCursor);
  section.addEventListener('pointermove', trackCursor, { passive: true });
  section.addEventListener('pointerleave', stopTracking);
  window.addEventListener('blur', stopTracking);
  window.addEventListener('scroll', () => { if (cursor) updateTargets(); }, { passive: true });
  new ResizeObserver(resize).observe(section);
  reduceMotion.addEventListener('change', stopTracking);
  resize();
}

function trackTouchPress(button) {
  function updatePress(event) {
    if (event.isPrimary && event.pointerType !== 'mouse') {
      button.toggleAttribute('data-pressing', event.type === 'pointerdown');
    }
  }
  for (const event of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(event, updatePress);
  }
}

function initDemoStars(section) {
  section.querySelectorAll('.chapter-demo-link').forEach(trackTouchPress);
  const stars = section.querySelector('.chapter-demo-stars');
  const observer = new IntersectionObserver(([entry]) => {
    stars.classList.toggle('is-visible', !stars.hidden && entry.intersectionRatio >= .5);
  }, { threshold: .5 });

  return chapter => {
    observer.disconnect();
    observer.takeRecords();
    stars.classList.remove('is-visible');
    const link = chapter.querySelector('.chapter-demo-link');
    stars.hidden = !link;
    if (!link) return;

    link.append(stars);
    observer.observe(stars);
  };
}

function initServiceChapters() {
  const section = document.querySelector('#services');
  const list = section.querySelector('.service-tabs');
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const arrows = [...section.querySelectorAll('[data-service-step]')];
  const status = section.querySelector('[data-service-status]');
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));
  const galleries = panels.map((panel) => panel.querySelector('.chapter-gallery'));
  const mobile = matchMedia('(max-width: 800px), (max-height: 540px) and (pointer: coarse)');
  const compactServices = matchMedia('(width < 1140px), (max-height: 540px) and (pointer: coarse)');
  const positionDemoStars = initDemoStars(section);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const closePriceDetails = initPriceDetails(section, reduceMotion);
  const galleryTiming = { duration: 920, easing: 'cubic-bezier(.47, .12, .38, 1)', fill: 'both' };
  let active = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
  let requested = active;
  let transition;
  list.style.setProperty('--tab-count', tabs.length);

  // Keep the focus order in sync with the layout, using the same links in both views.
  function positionServiceContent() {
    for (const panel of panels) {
      const price = panel.querySelector('.chapter-price');
      const gallery = panel.querySelector('.chapter-gallery-window');
      const demo = panel.querySelector('.chapter-demo-link');
      if (compactServices.matches) {
        price.after(gallery);
        if (demo) gallery.after(demo);
      } else {
        price.before(gallery);
        if (demo) price.querySelector('.chapter-price-row').append(demo);
      }
    }
  }

  function fadeDetails(panel, opacity, timing) {
    const elements = panel.querySelectorAll(':scope > :is(.chapter-copy, .chapter-price, .chapter-demo-link)');
    return Array.from(elements, element => element.animate({ opacity }, timing));
  }

  function positionTabIndicator() {
    const tab = tabs[active];
    list.style.setProperty('--tab-width', `${tab.offsetWidth}px`);
    list.style.setProperty('--tab-height', `${tab.offsetHeight}px`);
    list.style.setProperty('--tab-x', `${tab.offsetLeft}px`);
    list.style.setProperty('--tab-y', `${tab.offsetTop}px`);
  }

  function flightFrames(gallery, { leaving, upper }) {
    const sectionBounds = section.getBoundingClientRect();
    const { x, y, width, height } = gallery.getBoundingClientRect();
    // Measure against the section so the gallery begins and ends beyond its edges.
    const edgeX = upper ? sectionBounds.left - width * .08 : sectionBounds.right - width * .24;
    const edgeY = upper ? sectionBounds.top - height * .48 - 24 : sectionBounds.bottom + height * .56 + 24;
    // On small screens the price sits directly above or beside the gallery.
    const travelX = mobile.matches ? (upper ? -1 : 1) * width * 1.15 : edgeX - (x + width / 2);
    const travelY = mobile.matches ? 0 : edgeY - (y + height / 2);

    return Array.from({ length: 17 }, (_, index) => {
      const progress = index / 16;
      const distance = leaving ? progress : 1 - progress;
      // Each side keeps its own curve and depth when the carousel reverses.
      const shiftX = travelX * distance * (upper ? 1.38 - .38 * distance : .7 + .3 * distance);
      const shiftY = travelY * distance * (upper ? .58 + .42 * distance : .72 + .28 * distance);
      const depth = (upper ? -820 : -360) * distance;
      const pitch = (upper ? 14 : -11) * distance;
      const yaw = (upper ? -32 : 20) * distance;
      const roll = (upper ? -11 : 9) * distance;
      return {
        offset: progress,
        transform: `translate(${shiftX}px, ${shiftY}px) perspective(900px) translateZ(${depth}px) rotateX(${pitch}deg) rotateY(${yaw}deg) rotate(${roll}deg)`,
      };
    });
  }

  function loadGallery(gallery) {
    for (const image of gallery.querySelectorAll('img[data-src]')) {
      image.src = image.dataset.src;
      image.removeAttribute('data-src');
    }
  }

  // Warm desktop galleries when the tabs come into view. Compact layouts load on demand.
  if (!compactServices.matches && !navigator.connection?.saveData && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      if (!compactServices.matches) galleries.forEach(loadGallery);
    });
    observer.observe(list);
  }

  function select(next) {
    loadGallery(galleries[next]);
    requested = next;
    if (!transition && requested !== active) show(requested);
  }

  function adjacent(direction) {
    return (requested + direction + tabs.length) % tabs.length;
  }

  function finishTransition() {
    if (!transition) return;

    const { leaving, animations } = transition;
    transition = null;
    leaving.dataset.state = 'idle';
    animations.forEach((animation) => animation.cancel());
    if (requested !== active) show(requested);
  }

  function show(next) {
    closePriceDetails();
    const previous = active;
    const motion = !reduceMotion.matches && typeof galleries[next].animate === 'function';
    active = next;
    section.dataset.chapter = tabs[next].id.slice(4);
    tabs.forEach((tab, index) => {
      const selected = index === next;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute('aria-selected', String(selected));
      panels[index].inert = !selected;
      panels[index].setAttribute('aria-hidden', String(!selected));
      panels[index].dataset.state = selected ? 'active' : motion && index === previous ? 'leaving' : 'idle';
    });
    positionDemoStars(panels[active]);
    positionTabIndicator();
    if (arrows.includes(document.activeElement)) status.textContent = tabs[next].textContent.trim();

    if (!motion) return;

    // Follow the tab order, with the first and last tabs adjacent in the loop.
    const last = tabs.length - 1;
    const wrapsForward = previous === last && next === 0;
    const wrapsBackward = previous === 0 && next === last;
    const forward = wrapsForward || (next > previous && !wrapsBackward);
    const exitFrames = flightFrames(galleries[previous], { leaving: true, upper: !forward });
    const enterFrames = flightFrames(galleries[next], { leaving: false, upper: forward });
    const fadeOut = { duration: 230, easing: 'ease-in', fill: 'both' };
    const fadeIn = { duration: 335, delay: 220, easing: 'ease-out', fill: 'both' };
    const animations = [
      galleries[previous].animate(exitFrames, galleryTiming),
      galleries[next].animate(enterFrames, galleryTiming),
      ...fadeDetails(panels[previous], [1, 0], fadeOut),
      ...fadeDetails(panels[next], [0, 1], fadeIn),
    ];
    const current = { leaving: panels[previous], animations };
    transition = current;

    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (transition === current) finishTransition();
    });
  }

  tabs.forEach((tab, index) => tab.addEventListener('click', () => select(index)));
  arrows.forEach((arrow) => {
    arrow.addEventListener('click', () => select(adjacent(Number(arrow.dataset.serviceStep))));
    arrow.hidden = false;
  });
  list.addEventListener('keydown', (event) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    let next;
    if (direction) next = adjacent(direction);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;

    event.preventDefault();
    select(next);
    tabs[next].focus();
  });

  reduceMotion.addEventListener('change', (event) => {
    if (event.matches) finishTransition();
  });
  window.addEventListener('resize', finishTransition);

  if (compactServices.matches) positionServiceContent();
  compactServices.addEventListener('change', positionServiceContent);
  initServiceStarAttraction(section, reduceMotion);
  list.hidden = false;
  positionDemoStars(panels[active]);
  positionTabIndicator();
  new ResizeObserver(positionTabIndicator).observe(list);
}

function createPriceDriftPath() {
  const turn = 2 * Math.PI;
  const phase = Math.random() * turn;
  const tilt = Math.random() * turn;
  const tiltCos = Math.cos(tilt);
  const tiltSin = Math.sin(tilt);
  const amplitudeX = .016 + Math.random() * .007;
  const amplitudeY = .019 + Math.random() * .008;
  const startX = Math.cos(phase);
  const startY = Math.sin(phase);
  const steps = 72;

  const offsets = Array.from({ length: steps + 1 }, (_, step) => {
    const angle = phase + turn * step / steps;
    const x = Math.cos(angle) - startX;
    const y = .68 * (Math.sin(angle) - startY);
    return [
      amplitudeX * (x * tiltCos - y * tiltSin),
      amplitudeY * (x * tiltSin + y * tiltCos),
    ];
  });

  return { offsets, duration: 10000 + Math.random() * 6500 };
}

function initPriceDetails(section, reduceMotion) {
  const details = document.querySelector('#price-details');
  const title = details.querySelector('#price-details-title');
  const kind = details.querySelector('.price-details-kind');
  const amount = details.querySelector('.price-details-amount');
  const breakdown = details.querySelector('.price-details-items');
  const contactLink = details.querySelector('.price-contact-link');
  const triggers = section.querySelectorAll('.price-details-trigger');
  const closeButton = details.querySelector('.price-details-close');
  const map = details.querySelector('.price-map');
  const stars = [...map.querySelectorAll('.price-map-node, .price-map-speck')].map(point => ({
    point,
    line: point.closest('.price-map-branch')?.querySelector('.price-map-line'),
  }));
  const core = map.querySelector('.price-map-core');
  const branches = [...map.querySelectorAll('.price-map-branch')];
  const signal = document.createElement('span');
  signal.className = 'price-map-pulse';
  let highlighted;
  let pulses = [];

  function stopPulse() {
    pulses.forEach(animation => animation.cancel());
    pulses = [];
    signal.remove();
  }

  function clearHighlight() {
    if (!highlighted) return;
    highlighted.button.classList.remove('is-lit');
    highlighted.branch.classList.remove('is-lit');
    highlighted = null;
    stopPulse();
  }

  function highlight(button, branch) {
    clearHighlight();
    highlighted = { button, branch };
    button.classList.add('is-lit');
    branch.classList.add('is-lit');
    if (reduceMotion.matches || !signal.animate) return;

    // Ride the drifting branch without replacing its transform or entrance signal.
    branch.querySelector('.price-map-line').append(signal);
    pulses = [
      signal.animate([
        { transform: 'translateX(0)', opacity: 0 },
        { opacity: 1, offset: .24 },
        { opacity: 1, offset: .88 },
        { transform: 'translateX(100%)', opacity: 0 },
      ], { duration: 540, easing: 'cubic-bezier(.28,.55,.42,1)' }),
      core.animate([
        { transform: 'scale(1)' }, { transform: 'scale(1.09)', offset: .35 }, { transform: 'scale(1)' },
      ], { duration: 430, easing: 'ease-out' }),
      branch.querySelector('.price-map-node').animate([
        { scale: 1 }, { scale: 1.13 }, { scale: 1 },
      ], { delay: 370, duration: 300, easing: 'ease-out' }),
    ];
  }

  function bindPriceSteps() {
    breakdown.querySelectorAll('.price-details-list li').forEach((item, index) => {
      const branch = branches[index];
      if (!branch) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'price-step';
      button.append(...item.childNodes);
      item.append(button);
      button.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse') highlight(button, branch);
      });
      button.addEventListener('pointerleave', event => {
        if (event.pointerType === 'mouse' && highlighted?.button === button && !button.matches(':focus-visible')) clearHighlight();
      });
      button.addEventListener('focus', () => {
        if (button.matches(':focus-visible')) highlight(button, branch);
      });
      button.addEventListener('blur', () => {
        if (highlighted?.button === button) clearHighlight();
      });
      button.addEventListener('click', () => highlight(button, branch));
    });
  }
  const page = document.documentElement;
  let trigger;
  let returnFrame = 0;
  let mapVisible = false;
  let drifts = [];
  let driftPaths;
  let driftSize;

  const revealObserver = new IntersectionObserver(([entry]) => {
    if (!trigger || returnFrame) return;
    mapVisible = entry.isIntersecting;
    if (!mapVisible) {
      drifts.forEach(drift => drift.pause());
      return;
    }
    details.classList.add('is-presenting');
    resumeDrift();
  }, { threshold: .12 });

  function resumeDrift() {
    if (reduceMotion.matches) return;
    const { width, height } = map.getBoundingClientRect();
    if (!width || !height) return;
    if (driftSize?.width === width && driftSize.height === height) {
      drifts.forEach(drift => drift.play());
      return;
    }

    const elapsed = drifts[0]?.currentTime ?? 0;
    drifts.forEach(drift => drift.cancel());
    driftSize = { width, height };
    driftPaths ??= stars.map(createPriceDriftPath);

    const coreStyle = getComputedStyle(core);
    const centerX = parseFloat(coreStyle.left);
    const centerY = parseFloat(coreStyle.top);

    // Sample the same path for each point and its line, then animate transforms only.
    drifts = stars.flatMap(({ point, line }, index) => {
      const { offsets, duration } = driftPaths[index];
      const samples = offsets.map(([x, y]) => [x * width, y * height]);
      const timing = { duration, iterations: Infinity };
      const pointFrames = samples.map(([x, y]) => ({ transform: `translate3d(${x}px, ${y}px, 0)` }));
      if (!line) return [point.animate(pointFrames, timing)];

      const pointStyle = getComputedStyle(point);
      const baseX = parseFloat(pointStyle.left) - centerX;
      const baseY = parseFloat(pointStyle.top) - centerY;
      const baseLength = parseFloat(getComputedStyle(line).width);
      const lineFrames = samples.map(([x, y]) => {
        const dx = baseX + x;
        const dy = baseY + y;
        const angle = Math.atan2(dy, dx);
        const stretch = Math.hypot(dx, dy) / baseLength;
        return { transform: `rotate(${angle}rad) scaleX(${stretch})` };
      });
      return [point.animate(pointFrames, timing), line.animate(lineFrames, timing)];
    });

    const startTime = document.timeline.currentTime - elapsed;
    drifts.forEach(drift => { drift.startTime = startTime; });
  }

  function stopDrift() {
    drifts.forEach(drift => drift.cancel());
    drifts = [];
    driftPaths = undefined;
    driftSize = undefined;
  }

  function resetPresentation() {
    clearHighlight();
    revealObserver.unobserve(map);
    mapVisible = false;
    stopDrift();
    details.classList.remove('is-presenting', 'is-returning');
    page.classList.remove('price-details-returning');
    cancelAnimationFrame(returnFrame);
    returnFrame = 0;
  }

  function hide() {
    trigger.setAttribute('aria-expanded', 'false');
    details.hidden = true;
    trigger = null;
    resetPresentation();
  }

  function finishReturn() {
    const button = trigger;
    hide();
    section.scrollIntoView({ block: 'start', behavior: 'instant' });
    button.focus({ preventScroll: true });
    const bounds = button.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      button.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }

  function close(restoreFocus = false) {
    if (!trigger) return;
    if (!restoreFocus) {
      hide();
      return;
    }
    if (returnFrame) return;
    if (reduceMotion.matches) {
      finishReturn();
      return;
    }

    revealObserver.unobserve(map);
    drifts.forEach(drift => drift.pause());
    details.classList.add('is-returning');
    page.classList.add('price-details-returning');
    const startScroll = window.scrollY;
    const distance = section.getBoundingClientRect().top;
    const startTime = performance.now();

    function returnToServices(now) {
      const progress = Math.min(1, (now - startTime) / 480);
      const eased = .5 - Math.cos(Math.PI * progress) / 2;
      window.scrollTo({ top: startScroll + distance * eased, behavior: 'instant' });
      if (progress === 1) finishReturn();
      else returnFrame = requestAnimationFrame(returnToServices);
    }

    returnFrame = requestAnimationFrame(returnToServices);
  }

  [...triggers, closeButton].forEach(trackTouchPress);

  for (const button of triggers) {
    const chapter = button.closest('.service-chapter');
    const copy = chapter.querySelector('.price-details-copy');

    button.addEventListener('click', () => {
      if (trigger === button && !returnFrame) {
        close(true);
        return;
      }

      if (trigger && trigger !== button) hide();
      resetPresentation();
      trigger = button;
      button.setAttribute('aria-expanded', 'true');
      details.dataset.chapter = chapter.id.slice('chapter-'.length);
      title.textContent = copy.dataset.title || chapter.querySelector('h2').textContent.trim();
      kind.textContent = chapter.querySelector('.chapter-price-label').textContent;
      const price = chapter.querySelector('.chapter-price-amount');
      amount.replaceChildren(...price.cloneNode(true).childNodes);
      contactLink.textContent = copy.dataset.action;
      breakdown.replaceChildren(copy.content.cloneNode(true));
      bindPriceSteps();
      details.hidden = false;
      revealObserver.observe(map);
      title.focus({ preventScroll: true });
      details.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    });
  }

  closeButton.addEventListener('click', () => close(true));
  details.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close(true);
  });
  reduceMotion.addEventListener('change', (event) => {
    if (event.matches) {
      stopPulse();
      if (returnFrame) finishReturn();
      else stopDrift();
    } else if (mapVisible && !returnFrame) resumeDrift();
  });
  new ResizeObserver(() => {
    if (mapVisible && !returnFrame) resumeDrift();
  }).observe(map);
  return close;
}

function initContactLight() {
  const section = document.querySelector('#contact');
  const light = section.querySelector('.contact-light');
  const motion = matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
  const reset = () => light.style.removeProperty('transform');
  section.addEventListener('pointermove', event => {
    if (!motion.matches || event.pointerType !== 'mouse') return;
    const bounds = section.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - .5;
    const y = (event.clientY - bounds.top) / bounds.height - .5;
    light.style.transform = `translate(${x * 85}%, ${y * 48}%)`;
  }, { passive: true });
  section.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);
  motion.addEventListener('change', reset);
}

function initContactSparks() {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const turn = 2 * Math.PI;

  document.querySelectorAll('.contact-link-row').forEach(link => {
    const icon = link.querySelector('.contact-icon');

    const sparkLayer = document.createElement('span');
    sparkLayer.className = 'contact-icon-sparks';
    sparkLayer.setAttribute('aria-hidden', 'true');
    const sparks = ['contact-icon-spark contact-icon-spark-star', 'contact-icon-spark'].map(className => {
      const spark = document.createElement('span');
      spark.className = className;
      sparkLayer.append(spark);
      return spark;
    });
    icon.append(sparkLayer);

    let angle = Math.random() * turn;
    let nextSpark = 0;
    let hovered = false;
    let timer = null;

    function emit() {
      const spark = sparks[nextSpark];
      const opacity = nextSpark === 0 ? .68 : .52;
      nextSpark = 1 - nextSpark;

      // Keep some angular distance from the last flight, even after re-entering.
      angle = (angle + (.17 + Math.random() * .66) * turn) % turn;
      const start = 8 + Math.random() * 6;
      const end = 30 + Math.random() * 10;
      const shift = distance => {
        const x = (Math.cos(angle) * distance).toFixed(1);
        const y = (Math.sin(angle) * distance).toFixed(1);
        return 'translate(' + x + 'px, ' + y + 'px)';
      };

      spark.animate([
        { transform: shift(start) + ' scale(.8)', opacity: 0 },
        { offset: .27, transform: shift(22) + ' scale(.8)', opacity },
        { offset: .38, opacity },
        { transform: shift(end) + ' scale(.45)', opacity: 0 },
      ], 2200);
    }

    function update() {
      if (!reduceMotion.matches && (hovered || link.matches(':focus-visible'))) {
        if (timer !== null) return;
        nextSpark = Math.random() < .5 ? 0 : 1;
        emit();
        timer = setInterval(emit, 1450);
      } else if (timer !== null) {
        clearInterval(timer);
        timer = null;
        sparks.forEach(spark => spark.getAnimations().forEach(animation => animation.cancel()));
      }
    }

    function updatePointer(event) {
      if (event.pointerType === 'touch') return;
      hovered = event.type === 'pointerenter';
      update();
    }

    link.addEventListener('pointerenter', updatePointer);
    link.addEventListener('pointerleave', updatePointer);
    link.addEventListener('focus', update);
    link.addEventListener('blur', update);
    reduceMotion.addEventListener('change', update);
  });
}

function initContactQr() {
  const qr = document.querySelector('#telegram-qr');
  if (!qr) return;

  // Keep the code inline on desktops and in browsers without Popover support.
  if ('showPopover' in qr) {
    const compact = matchMedia('(max-width: 680px), (max-height: 540px) and (pointer: coarse)');
    const toggle = document.querySelector('.contact-qr-toggle');
    const close = qr.querySelector('.contact-qr-close');
    function updateQrLayout() {
      qr.toggleAttribute('popover', compact.matches);
      toggle.hidden = close.hidden = !compact.matches;
    }
    updateQrLayout();
    compact.addEventListener('change', updateQrLayout);
  }

  const art = qr.querySelector('.contact-qr-art');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const observer = new IntersectionObserver(([entry]) => {
    art.classList.toggle('is-sparking', entry.intersectionRatio >= .5);
  }, { threshold: .5 });
  observer.observe(art);
}

initSiteHeader();
initServiceChapters();
initGalleryPreview();
initSectionReveals();
initContactLight();
initContactSparks();
initContactQr();
