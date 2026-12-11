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
      const pull = Math.min(.18, 64 / Math.max(1, Math.hypot(dx, dy)));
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

function initServiceChapters() {
  const section = document.querySelector('#services');
  const list = section.querySelector('.service-tabs');
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const arrows = [...section.querySelectorAll('[data-service-step]')];
  const status = section.querySelector('[data-service-status]');
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));
  const galleries = panels.map((panel) => panel.querySelector('.chapter-gallery'));
  const details = panels.map((panel) => [...panel.querySelectorAll('.chapter-copy, .chapter-price')]);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const closePriceDetails = initPriceDetails(section, reduceMotion);
  const galleryTiming = { duration: 920, easing: 'cubic-bezier(.47, .12, .38, 1)', fill: 'both' };
  let active = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
  let requested = active;
  let transition;
  list.style.setProperty('--tab-count', tabs.length);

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
    const travelX = edgeX - (x + width / 2);
    const travelY = edgeY - (y + height / 2);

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

  function select(next) {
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
      ...details[previous].map((element) => element.animate({ opacity: [1, 0] }, fadeOut)),
      ...details[next].map((element) => element.animate({ opacity: [0, 1] }, fadeIn)),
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

  initServiceStarAttraction(section, reduceMotion);
  list.hidden = false;
  positionTabIndicator();
  new ResizeObserver(positionTabIndicator).observe(list);
}

function initPriceDetails(section, reduceMotion) {
  const details = document.querySelector('#price-details');
  const title = details.querySelector('#price-details-title');
  const hole = details.querySelector('.price-black-hole');
  const video = hole.querySelector('.price-black-hole-video');
  const service = details.querySelector('.price-details-service');
  const list = details.querySelector('.price-details-list');
  const flightLayer = document.querySelector('.price-item-flights');
  const background = details.querySelector('.price-vortex');
  const vortex = initPriceVortex(background, hole, reduceMotion);
  const page = document.documentElement;
  const labelOrigin = 'var(--item-center) var(--item-origin) scale(.5)';
  const orbit = hole.parentElement;
  const formationDuration = 740;
  const itemFlightDuration = 1600;
  const loopStart = 1.5;
  const canPlayVideo = Boolean(video.canPlayType('video/mp4; codecs="avc1.64002a"') ||
    video.canPlayType('video/webm; codecs="vp9"'));
  const preloadObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    preloadVideo();
    preloadObserver.disconnect();
  }, { rootMargin: '320px 0px' });
  const revealObserver = new IntersectionObserver(([entry]) => {
    orbitVisible = entry.isIntersecting;
    if (details.hasAttribute('data-awaiting-reveal')) {
      if (entry.intersectionRatio >= .2 && !cancelVideoStart) playReveal();
    } else if (hole.hasAttribute('data-video')) {
      if (orbitVisible) resumeVideo();
      else video.pause();
    }
  }, { threshold: [0, .2], rootMargin: '0px 0px -44px' });
  let trigger;
  let animations = [];
  let cancelVideoStart;
  let cancelFlights;
  let vortexDelay;
  let orbitVisible = false;
  let frame = 0;
  let closing = false;

  function stopMotion() {
    revealObserver.unobserve(orbit);
    delete details.dataset.awaitingReveal;
    cancelVideoStart?.();
    cancelVideoStart = null;
    for (const animation of animations) animation.cancel();
    animations = [];
    cancelFlights?.();
    cancelFlights = null;
    clearTimeout(vortexDelay);
    cancelAnimationFrame(frame);
    frame = 0;
    page.classList.remove('price-details-returning');
  }

  function showStill() {
    video.pause();
    delete hole.dataset.video;
    delete hole.dataset.matte;
  }

  function resumeVideo() {
    if (video.ended) video.currentTime = loopStart;
    video.play().catch(() => {
      if (orbitVisible && !closing) showStill();
    });
  }

  function preloadVideo() {
    if (canPlayVideo && !reduceMotion.matches) video.preload = 'auto';
  }

  function videoHasTransparency() {
    // The top-left pixel is transparent throughout the clip.
    const probe = document.createElement('canvas');
    probe.width = probe.height = 1;
    const context = probe.getContext('2d');
    if (!context) return false;
    try {
      context.drawImage(video, 0, 0, 1, 1, 0, 0, 1, 1);
      return context.getImageData(0, 0, 1, 1).data[3] < 16;
    } catch (error) {
      // Local file previews can play the video even when pixel reads are blocked.
      return error.name === 'SecurityError' && location.protocol === 'file:';
    }
  }

  function startReveal(hasVideo) {
    delete details.dataset.awaitingReveal;
    if (hasVideo) {
      hole.dataset.video = '';
      hole.toggleAttribute('data-matte', video.currentSrc.endsWith('.mp4'));
      if (!orbitVisible) video.pause();
      vortexDelay = setTimeout(() => vortex?.start(), formationDuration);
    } else {
      showStill();
      vortex?.start();
    }
    if (reduceMotion.matches) return;

    if (!hasVideo) {
      animations.push(hole.querySelector('.price-black-hole-fallback').animate([
        { opacity: 0, transform: 'scale(.25)', filter: 'brightness(.9)' },
        { opacity: .82, transform: 'scale(.72)', filter: 'brightness(1.15)', offset: .43 },
        { opacity: 1, transform: 'scale(1)', filter: 'brightness(1)' }
      ], { duration: formationDuration, easing: 'cubic-bezier(.28, .1, .24, 1)' }));
    }

    cancelFlights = animatePriceItems(list, flightLayer, hole, itemFlightDuration);
  }

  function playReveal() {
    if (reduceMotion.matches || !canPlayVideo) {
      startReveal(false);
      return;
    }

    if (video.currentTime > 0) video.currentTime = 0;
    let waiting = true;
    const finish = played => {
      if (!waiting) return;
      waiting = false;
      clearTimeout(timer);
      cancelVideoStart = null;
      startReveal(played);
    };
    const timer = setTimeout(() => finish(false), 900);
    cancelVideoStart = () => {
      waiting = false;
      clearTimeout(timer);
      video.pause();
    };
    video.play().then(() => {
      if (waiting) finish(video.currentSrc.endsWith('.mp4') || videoHasTransparency());
    }, () => finish(false));
  }

  function expandHole() {
    stopMotion();
    showStill();
    if (reduceMotion.matches) {
      startReveal(false);
      return;
    }
    preloadVideo();
    details.dataset.awaitingReveal = '';
    revealObserver.observe(orbit);
  }

  function collapseHole() {
    if (reduceMotion.matches || details.hasAttribute('data-awaiting-reveal')) {
      section.scrollIntoView({ block: 'start', behavior: 'instant' });
      finishClosing();
      return;
    }

    const elements = [hole, ...list.children];
    const currentFrames = elements.map(element => {
      const { opacity, transform } = getComputedStyle(element);
      return { opacity, transform };
    });
    stopMotion();

    const duration = 710;
    animations = elements.map((element, index) => element.animate([
      currentFrames[index],
      { opacity: 0, transform: element === hole ? 'scale(.035)' : labelOrigin }
    ], {
      duration: element === hole ? duration : 410,
      easing: 'cubic-bezier(.5, 0, .65, 1)',
      fill: 'forwards'
    }));
    animations.push(background.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration, easing: 'ease-out', fill: 'forwards'
    }));

    const startScroll = window.scrollY;
    const scrollDistance = section.getBoundingClientRect().top;
    const startTime = performance.now();
    page.classList.add('price-details-returning');

    function tick(now) {
      const time = Math.min(1, Math.max(0, (now - startTime) / duration));
      const eased = (1 - Math.cos(Math.PI * time)) / 2;
      window.scrollTo({ top: startScroll + scrollDistance * eased, behavior: 'instant' });

      if (time < 1) frame = requestAnimationFrame(tick);
      else finishClosing();
    }
    frame = requestAnimationFrame(tick);
  }

  function hide() {
    trigger.setAttribute('aria-expanded', 'false');
    trigger = null;
    closing = false;
    details.hidden = true;
    showStill();
    vortex?.stop();
    stopMotion();
  }

  function finishClosing() {
    const button = trigger;
    hide();
    button.focus({ preventScroll: true });
  }

  function close(restoreFocus = false) {
    if (!trigger) return;
    if (!restoreFocus) {
      hide();
      return;
    }
    if (closing) return;

    closing = true;
    collapseHole();
  }

  for (const button of section.querySelectorAll('.price-details-trigger')) {
    const chapter = button.closest('.service-chapter');
    const items = chapter.querySelector('.price-details-items');

    button.addEventListener('click', () => {
      if (trigger === button && !closing) {
        close(true);
        return;
      }

      if (trigger !== button) close();
      closing = false;
      trigger = button;
      trigger.setAttribute('aria-expanded', 'true');
      details.dataset.chapter = section.dataset.chapter;
      service.textContent = chapter.querySelector('h2').textContent.trim();
      list.replaceChildren(items.content.cloneNode(true));
      details.hidden = false;
      title.focus({ preventScroll: true });
      expandHole();
      details.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    });
  }

  details.querySelector('.price-details-close').addEventListener('click', () => close(true));
  preloadObserver.observe(section);
  details.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close(true);
  });
  video.addEventListener('ended', () => {
    if (orbitVisible && !closing && hole.hasAttribute('data-video')) resumeVideo();
  });
  video.addEventListener('error', showStill);
  reduceMotion.addEventListener('change', (event) => {
    if (!event.matches || !trigger) return;

    showStill();
    if (closing) collapseHole();
    else {
      stopMotion();
      startReveal(false);
    }
  });
  return close;
}

function initContactSparks() {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const turn = 2 * Math.PI;

  document.querySelectorAll('.contact-link-row').forEach(row => {
    const icon = row.querySelector('dt');
    const link = row.querySelector('a');
    if (!icon || !link) return;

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

    row.addEventListener('pointerenter', updatePointer);
    row.addEventListener('pointerleave', updatePointer);
    link.addEventListener('focus', update);
    link.addEventListener('blur', update);
    reduceMotion.addEventListener('change', update);
  });
}

function initContactQr() {
  const art = document.querySelector('.contact-qr-art');
  if (!art || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const observer = new IntersectionObserver(([entry]) => {
    art.classList.toggle('is-sparking', entry.intersectionRatio >= .5);
  }, { threshold: .5 });
  observer.observe(art);
}

initSiteHeader();
initServiceChapters();
initContactSparks();
initContactQr();
