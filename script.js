'use strict';

function initSiteHeader() {
  const header = document.querySelector('.site-top');
  if (!header) return;

  const threshold = 8;
  let previousY = Math.max(0, window.scrollY);

  window.addEventListener('scroll', () => {
    const scrollY = Math.max(0, window.scrollY);
    const distance = scrollY - previousY;
    if (scrollY > threshold && Math.abs(distance) < threshold) return;

    header.classList.toggle('is-scroll-hidden', scrollY > threshold && distance > 0);
    previousY = scrollY;
  }, { passive: true });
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
  list.addEventListener('keydown', (event) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    let next;
    if (direction) next = (requested + direction + tabs.length) % tabs.length;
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
  const service = details.querySelector('.price-details-service');
  const list = details.querySelector('.price-details-list');
  const page = document.documentElement;
  const labelOrigin = 'var(--item-center) var(--item-origin) scale(.5)';
  const labelFlights = [
    { angle: 178, duration: 1080 },
    { angle: -170, duration: 1050 },
    { angle: -174, duration: 1100 },
    { angle: 142, duration: 1000 }
  ];
  const flightPoses = [
    [0, 1], [.14, 1.02], [.28, .96], [.41, .83], [.54, .58],
    [.67, .27], [.8, .05], [.91, -.028], [1, 0]
  ];
  const formationDuration = 2000;
  let trigger;
  let holeScene;
  let iconSpin;
  let animations = [];
  let frame = 0;
  let closing = false;

  function stopMotion() {
    for (const animation of animations) animation.cancel();
    animations = [];
    cancelAnimationFrame(frame);
    frame = 0;
    page.classList.remove('price-details-returning');
  }

  function expandHole() {
    stopMotion();
    if (holeScene === undefined) holeScene = initPriceBlackHole(hole, reduceMotion, formationDuration);
    holeScene?.start();
    if (reduceMotion.matches) return;

    const fallbackReveal = holeScene ? null : hole.querySelector('.price-black-hole-fallback').animate([
      { opacity: 0, clipPath: 'circle(19%)', transform: 'scale(.035)' },
      { opacity: 1, clipPath: 'circle(34%)', transform: 'scale(.21)', offset: .2 },
      { opacity: 1, clipPath: 'circle(72%)', transform: 'scale(1)' }
    ], { duration: formationDuration, easing: 'cubic-bezier(.3, .22, .45, 1)' });

    const viewportWidth = page.clientWidth;
    const viewportHeight = window.innerHeight;
    const topEntryDrift = window.matchMedia('(max-width: 680px)').matches ? .60 : -.11;
    const scrollInset = (parseFloat(getComputedStyle(page).scrollPaddingTop) || 0) +
      (parseFloat(getComputedStyle(details).scrollMarginTop) || 0);
    const scrollTarget = window.scrollY + details.getBoundingClientRect().top - scrollInset;
    const scrollLimit = page.scrollHeight - viewportHeight;
    const scrollOffset = Math.min(scrollLimit, Math.max(0, scrollTarget)) - window.scrollY;
    const items = [...list.children];
    const itemBounds = items.map(label => label.getBoundingClientRect());
    const labels = items.map((label, index) => {
      const { angle, duration } = labelFlights[index];
      const { left, top, width, height } = itemBounds[index];
      const centerX = left + width / 2;
      const centerY = top + height / 2;
      const radians = angle * Math.PI / 180;
      const cosine = Math.abs(Math.cos(radians));
      const sine = Math.abs(Math.sin(radians));
      const clearanceX = (width * cosine + height * sine) / 2 + 36;
      const clearanceY = (width * sine + height * cosine) / 2 + 36;
      const [x, y] = [
        [viewportWidth * topEntryDrift, scrollOffset - centerY - clearanceY],
        [viewportWidth - centerX + clearanceX, -viewportHeight * .11],
        [viewportWidth * .07, scrollLimit - window.scrollY + viewportHeight - centerY + clearanceY],
        [-centerX - clearanceX, viewportHeight * .09]
      ][index];
      const distance = Math.hypot(x, y);
      const bend = Math.min(145, viewportWidth * .24, distance * .34) / distance;
      const pull = index === 2 ? .1 : .42;
      const controlX = x * pull - y * bend;
      const controlY = y * pull + x * bend;
      const flight = flightPoses.map(([offset, turn]) => {
        const remaining = 1 - offset;
        const curve = 2 * remaining * offset;
        const tx = remaining ** 2 * x + curve * controlX;
        const ty = remaining ** 2 * y + curve * controlY;
        return {
          offset,
          opacity: Math.min(1, offset * 4),
          transform: `var(--item-center) translate(${tx}px, ${ty}px) rotate(${angle * turn}deg) scale(${.82 + offset * .18})`
        };
      });
      return label.animate(flight, {
        delay: 510 + index * 100,
        duration,
        easing: 'cubic-bezier(.43, .14, .31, .94)',
        fill: 'backwards'
      });
    });
    animations = labels;
    if (fallbackReveal) animations.push(fallbackReveal);
  }

  function collapseHole() {
    if (reduceMotion.matches) {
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
    holeScene?.stop();
    stopMotion();
    iconSpin?.cancel();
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
    const icon = button.querySelector('.price-details-icon');

    button.addEventListener('click', () => {
      if (trigger === button && !closing) {
        close(true);
        return;
      }

      if (trigger !== button) close();
      closing = false;
      trigger = button;
      trigger.setAttribute('aria-expanded', 'true');
      service.textContent = chapter.querySelector('h2').textContent.trim();
      list.replaceChildren(items.content.cloneNode(true));
      details.hidden = false;
      title.focus({ preventScroll: true });
      expandHole();
      details.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'instant' : 'smooth' });

      iconSpin?.cancel();
      if (!reduceMotion.matches && typeof icon.animate === 'function') {
        iconSpin = icon.animate({ transform: ['rotate(0deg)', 'rotate(360deg)'] },
          { duration: 850, easing: 'ease-in-out' });
      }
    });
  }

  details.querySelector('.price-details-close').addEventListener('click', () => close(true));
  details.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close(true);
  });
  reduceMotion.addEventListener('change', (event) => {
    if (!event.matches || !trigger) return;

    iconSpin?.cancel();
    if (closing) collapseHole();
    else stopMotion();
  });
  return close;
}

initSiteHeader();
initServiceChapters();
