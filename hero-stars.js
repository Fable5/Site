(() => {
  'use strict';

  const canvas = document.querySelector('.hero-stars');
  const context = canvas?.getContext('2d');
  if (!context) return;

  const screen = canvas.parentElement;
  const hero = screen.parentElement;
  const copy = hero.querySelector('.hero-copy');
  const visual = hero.querySelector('.hero-visual');
  const header = document.querySelector('.site-top');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const fullTurn = Math.PI * 2;
  const cameraDistance = .45;
  const orange = [223, 105, 41];
  const white = [255, 255, 255];
  const stars = [
    [.065, .20, 17, .83, orange], [.21, .145, 7, .52, white],
    [.36, .19, 11, .66, white], [.49, .14, 8, .55, orange],
    [.865, .115, 8, .54, white], [.947, .22, 16, .8, orange],
    [.948, .765, 9, .55, white], [.84, .89, 11, .65, white],
    [.525, .84, 15, .78, orange], [.355, .89, 7, .49, white],
    [.14, .863, 11, .64, white],
  ];
  const portraitStars = [
    [.12, .165, 14, .84, orange], [.86, .175, 9, .63, white],
    [.075, .385, 7, .56, white], [.15, .52, 9, .56, white],
    [.90, .49, 15, .84, orange], [.945, .315, 7, .53, white],
  ];

  let seed = 41;
  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  }

  const specks = Array.from({ length: 1050 }, () => {
    const azimuth = random() * fullTurn;
    const distance = 4.5 + random() * 4;
    return {
      x: Math.sin(azimuth) * distance,
      y: (random() - .5) * distance * 1.3,
      z: Math.cos(azimuth) * distance,
      distance, brightness: random(), phase: random() * fullTurn,
      color: random() < .18 ? '#df6929' : '#fff',
    };
  });

  let width = 0;
  let height = 0;
  let focalLength = 1;
  let brightest = [];
  let orbit = 0;
  let visible = true;
  let frame = 0;
  let lastDraw = 0;
  let lastOrbit = 0;
  let idleTime = 0;
  const pointer = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  let clearArea;

  // Map the moving artwork back into canvas coordinates during the opening zoom.
  function measureClearArea() {
    const bounds = canvas.getBoundingClientRect();
    const text = copy.getBoundingClientRect();
    const mark = visual.getBoundingClientRect();
    const ratio = width / (bounds.width || 1);
    clearArea = {
      left: (text.left - bounds.left) * ratio,
      right: (text.right - bounds.left) * ratio,
      top: (text.top - bounds.top) * ratio,
      bottom: (text.bottom - bounds.top) * ratio,
      header: ((header?.offsetHeight || 0) + screen.getBoundingClientRect().top - bounds.top) * ratio,
      x: (mark.left + mark.width / 2 - bounds.left) * ratio,
      y: (mark.top + mark.height / 2 - bounds.top) * ratio,
      radius: mark.width * ratio * .47,
    };
  }

  function visibilityAt(x, y, radius) {
    const a = clearArea;
    const textGap = Math.max(a.left - x, x - a.right, a.top - y, y - a.bottom);
    const ringGap = Math.hypot(x - a.x, y - a.y) - a.radius;
    const gap = Math.min(textGap, ringGap, y - a.header, x, width - x, height - y);
    const fade = Math.max(0, Math.min(1, (gap - radius - 5) / Math.min(32, width * .045)));
    return fade * fade * (3 - 2 * fade);
  }

  function placeBrightStars() {
    const layout = height >= width && width < 1140 ? portraitStars : stars;
    return Array.from({ length: 4 }, (_, side) => layout.map(([x, y, radius, opacity, color], index) => {
      const distance = radius >= 14 ? 1.25 : 2.9;
      const horizontal = (x - .5) * width / focalLength;
      // Start from the frontal composition, then place stars around the rest of the sky.
      const bearing = Math.atan(horizontal) + Math.asin(horizontal * cameraDistance / (distance * Math.hypot(1, horizontal)));
      const azimuth = bearing + side * fullTurn / 4 + (side ? Math.sin(index * 2.3 + side) * .11 : 0);
      const vertical = (side % 2 ? .5 - y : y - .5) + (side ? Math.cos(index * 1.6 + side) * .065 : 0);
      const elevation = vertical * (distance * Math.cos(bearing) + cameraDistance);
      return { x: Math.sin(azimuth) * distance, y: elevation, z: Math.cos(azimuth) * distance, distance, radius, opacity, color };
    })).flat();
  }

  function project(point, cosine, sine) {
    const behindLogo = point.x * sine + point.z * cosine;
    if (behindLogo <= 0) return null;

    const depth = cameraDistance + behindLogo;
    const horizontal = point.x * cosine - point.z * sine;
    const x = width / 2 + focalLength * (horizontal + pointer.x * .055) / depth;
    const y = height / 2 + (height * point.y + focalLength * pointer.y * .04) / depth;
    if (x < -32 || x > width + 32 || y < -32 || y > height + 32) return null;
    return { x, y, scale: (point.distance + cameraDistance) / depth };
  }

  function drawStar({ radius, opacity, color }, index, time, position) {
    const phase = index * 1.91;
    const depth = radius / 20;
    time *= radius >= 14 ? 1 : .58;
    const centerX = position.x + Math.sin(time * .57 + phase) * 3 * depth;
    const centerY = position.y + Math.sin(time * .83 + phase) * 7 * depth;
    const size = radius * Math.min(position.scale, 1.35) * Math.min(1, .59 + width / 2500);
    const alpha = opacity * visibilityAt(centerX, centerY, size);
    if (!alpha) return;
    const yaw = Math.atan2(position.x - width / 2, focalLength) * .6 + Math.sin(time * .62 + phase) * .36;
    const pitch = Math.cos(time * .48 + phase) * .34 - pointer.y * .13;
    const roll = Math.sin(time * .39 + phase) * .28;
    if (radius >= 14) {
      const reach = size * 2.6;
      const halo = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, reach);
      halo.addColorStop(0, '#ffab75');
      halo.addColorStop(.35, '#df69296b');
      halo.addColorStop(1, '#df692900');
      context.globalAlpha = alpha * .24;
      context.fillStyle = halo;
      context.fillRect(centerX - reach, centerY - reach, reach * 2, reach * 2);
    }
    drawNodstarStar(context, centerX, centerY, size, yaw, pitch, roll, color, alpha);
  }

  function draw(time, turn) {
    context.clearRect(0, 0, width, height);
    // Let the sky drift in the opposite direction as the camera passes the mark.
    const angle = Math.sin(turn * Math.PI) ** 2 * .135;
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    const count = Math.min(specks.length, Math.max(570, Math.round(width * height / 1850)));
    for (let index = 0; index < count; index++) {
      const star = specks[index];
      const position = project(star, cosine, sine);
      if (!position) continue;
      const size = (.65 + star.brightness * 1.05) * Math.min(position.scale, 1.4);
      const alpha = visibilityAt(position.x, position.y, size);
      if (!alpha) continue;
      context.fillStyle = star.color;
      context.globalAlpha = alpha * (.11 + .31 * star.brightness) * (.85 + .15 * Math.sin(time * .42 + star.phase));
      context.fillRect(position.x, position.y, size, size);
    }
    brightest.forEach((star, index) => {
      const position = project(star, cosine, sine);
      if (position) drawStar(star, index, time, position);
    });
    context.globalAlpha = 1;
  }

  function render(now) {
    frame = 0;
    const reduced = reduceMotion.matches;
    const turn = reduced ? 0 : orbit;
    const frameRate = turn === lastOrbit ? 35 : 65;
    if (reduced || now - lastDraw >= 1000 / frameRate) {
      const elapsed = Math.min(now - lastDraw, 70);
      const blend = 1 - Math.exp(-elapsed / 135);
      pointer.x = reduced ? 0 : pointer.x + (target.x - pointer.x) * blend;
      pointer.y = reduced ? 0 : pointer.y + (target.y - pointer.y) * blend;
      if (!reduced && (orbit >= 1 || !hero.classList.contains('has-hero-animation'))) idleTime += elapsed / 1000;
      if (!clearArea || turn !== lastOrbit) measureClearArea();
      draw(reduced ? 0 : idleTime, turn);
      lastOrbit = turn;
      lastDraw = now;
    }
    if (!reduced) schedule();
  }

  function schedule() {
    if (visible && width && !frame) frame = requestAnimationFrame(render);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    clearArea = null;
    focalLength = Math.max(1, width * .58, height * .48);
    brightest = placeBrightStars();
    const resolution = Math.min(window.devicePixelRatio || 1, 1.5);
    const pixelWidth = Math.max(1, Math.round(width * resolution));
    const pixelHeight = Math.max(1, Math.round(height * resolution));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    context.setTransform(resolution, 0, 0, resolution, 0, 0);
    lastDraw = 0;
    schedule();
  }

  function resetPointer() {
    target.x = target.y = 0;
  }

  hero.addEventListener('hero-orbit', event => {
    orbit = event.detail;
  });
  screen.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduceMotion.matches) return;
    const bounds = screen.getBoundingClientRect();
    target.x = 2 * (event.clientX - bounds.left) / bounds.width - 1;
    target.y = 2 * (event.clientY - bounds.top) / bounds.height - 1;
  }, { passive: true });
  screen.addEventListener('pointerleave', resetPointer);
  window.addEventListener('blur', resetPointer);
  reduceMotion.addEventListener('change', () => {
    clearArea = null;
    resetPointer();
    schedule();
  });

  const observer = new ResizeObserver(resize);
  observer.observe(screen);
  observer.observe(copy);
  observer.observe(visual);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) {
      cancelAnimationFrame(frame);
      frame = 0;
      resetPointer();
    }
    schedule();
  }).observe(screen);
})();
