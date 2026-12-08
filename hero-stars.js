(() => {
  'use strict';

  const canvas = document.querySelector('.hero-stars');
  const context = canvas?.getContext('2d');
  if (!context) return;

  const screen = canvas.parentElement;
  const hero = screen.parentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const fullTurn = Math.PI * 2;
  const cameraDistance = .45;
  const orange = [223, 105, 41];
  const white = [255, 255, 255];
  const stars = [
    [.065, .24, 17, .72, orange], [.19, .145, 8, .54, white],
    [.38, .20, 12, .68, white], [.53, .115, 9, .54, orange],
    [.76, .13, 11, .59, white], [.935, .285, 20, .76, orange],
    [.905, .68, 11, .60, white], [.78, .83, 16, .67, white],
    [.56, .775, 15, .66, orange], [.33, .85, 10, .54, white],
    [.10, .755, 11, .60, white],
  ];

  const outline = [
    [0, -1, 0], [.23, -.24, 0], [.81, 0, 0], [.23, .24, 0],
    [0, 1, 0], [-.23, .24, 0], [-.81, 0, 0], [-.23, -.24, 0],
  ];
  const vertices = [...outline, [0, 0, .34], [0, 0, -.26]];
  const faces = outline.flatMap((_, index) => {
    const next = (index + 1) % outline.length;
    return [[8, index, next], [9, next, index]];
  });

  let seed = 41;
  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  }

  const specks = Array.from({ length: 1050 }, () => {
    const azimuth = random() * fullTurn;
    const distance = 2.2 + random() * 3.4;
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

  function placeBrightStars() {
    return Array.from({ length: 4 }, (_, side) => stars.map(([x, y, radius, opacity, color], index) => {
      const distance = 1.3 + (index % 4) * .25;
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
    const centerX = position.x + Math.sin(time * .57 + phase) * 3 * depth;
    const centerY = position.y + Math.sin(time * .83 + phase) * 7 * depth;
    const size = radius * position.scale * Math.min(1, .59 + width / 2500);
    const yaw = Math.atan2(position.x - width / 2, focalLength) * .6 + Math.sin(time * .62 + phase) * .36;
    const pitch = Math.cos(time * .48 + phase) * .34 - pointer.y * .13;
    const roll = Math.sin(time * .39 + phase) * .28;
    const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
    const sinPitch = Math.sin(pitch), cosPitch = Math.cos(pitch);
    const sinRoll = Math.sin(roll), cosRoll = Math.cos(roll);

    const points = vertices.map(([x, y, z]) => {
      const tiltedX = x * cosYaw + z * sinYaw;
      const depth = z * cosYaw - x * sinYaw;
      const tiltedY = y * cosPitch - depth * sinPitch;
      const viewZ = y * sinPitch + depth * cosPitch;
      const viewX = tiltedX * cosRoll - tiltedY * sinRoll;
      const viewY = tiltedX * sinRoll + tiltedY * cosRoll;
      const scale = size * 4 / (4 - viewZ);
      return { x: viewX, y: viewY, z: viewZ, px: centerX + viewX * scale, py: centerY + viewY * scale };
    });

    // Draw the far facets first and light each face from the upper left.
    const sortedFaces = faces.map(face => face.map(index => points[index]))
      .sort((a, b) => a[0].z + a[1].z + a[2].z - b[0].z - b[1].z - b[2].z);
    context.globalAlpha = opacity;
    for (const [a, b, c] of sortedFaces) {
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
      const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nz <= 0) continue;

      const light = Math.max(0, (-.44 * nx - .49 * ny + .74 * nz) / Math.hypot(nx, ny, nz));
      const shade = .34 + .66 * light;
      context.fillStyle = `rgb(${color.map(channel => Math.round(channel * shade)).join(' ')})`;
      context.beginPath();
      context.moveTo(a.px, a.py);
      context.lineTo(b.px, b.py);
      context.lineTo(c.px, c.py);
      context.closePath();
      context.fill();
    }
  }

  function draw(time, turn) {
    context.clearRect(0, 0, width, height);
    // The points stay fixed in space. Only the camera's horizontal bearing changes.
    const angle = turn * fullTurn;
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    const count = Math.min(specks.length, Math.max(350, Math.round(width * height / 1850)));
    for (let index = 0; index < count; index++) {
      const star = specks[index];
      const position = project(star, cosine, sine);
      if (!position) continue;
      const size = (.55 + star.brightness * 1.2) * position.scale;
      context.fillStyle = star.color;
      context.globalAlpha = (.12 + .36 * star.brightness) * (.8 + .2 * Math.sin(time * .85 + star.phase));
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
      draw(reduced ? 0 : idleTime, turn);
      lastOrbit = turn;
      lastDraw = now;
    }
    if (!reduced) schedule();
  }

  function schedule() {
    if (visible && !frame) frame = requestAnimationFrame(render);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    focalLength = Math.max(1, width * .58, height * .48);
    brightest = placeBrightStars();
    const resolution = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(width * resolution));
    canvas.height = Math.max(1, Math.round(height * resolution));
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
    resetPointer();
    schedule();
  });

  new ResizeObserver(resize).observe(screen);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) {
      cancelAnimationFrame(frame);
      frame = 0;
      resetPointer();
    }
    schedule();
  }).observe(screen);
  resize();
})();
