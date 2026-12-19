(() => {
  'use strict';

  const section = document.querySelector('#how-we-work');
  const backgroundGlow = section?.querySelector('.work-process-glow');
  const canvas = section?.querySelector('.work-constellation-sky');
  const context = canvas?.getContext('2d');
  if (!context || typeof drawNodstarStar !== 'function' || !window.IntersectionObserver || !window.ResizeObserver) return;

  const track = section.querySelector('.work-constellation');
  const markers = [...track.querySelectorAll('.work-process-star')];
  const steps = [...track.querySelectorAll('.work-process-step')];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const verticalLayout = matchMedia('(width < 480px), (max-width: 680px) and (height > 540px)');
  const cycleDuration = 3.6;
  const linkDuration = .85;
  const starColor = [255, 170, 107];
  const dust = [
    [.09, -13, .9], [.19, 13, .6], [.27, -21, .65], [.42, 17, 1.25],
    [.53, -10, .8], [.65, 23, .65], [.76, -16, 1.15], [.89, 12, .7],
  ];
  const pointer = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  let anchors = [];
  let width = 0;
  let height = 0;
  let frame = 0;
  let start = 0;
  let lastDraw = 0;
  let visible = false;

  function glow(x, y, radius, intensity) {
    const light = context.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, `rgb(255 153 83 / ${intensity})`);
    light.addColorStop(.45, `rgb(223 105 41 / ${intensity * .34})`);
    light.addColorStop(1, 'rgb(223 105 41 / 0)');
    context.fillStyle = light;
    context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }

  function pointOnLink({ a, control, b }, progress) {
    const rest = 1 - progress;
    return {
      x: rest * rest * a.x + 2 * rest * progress * control.x + progress * progress * b.x,
      y: rest * rest * a.y + 2 * rest * progress * control.y + progress * progress * b.y,
    };
  }

  function smoothstep(value) {
    const amount = Math.max(0, Math.min(1, value));
    return amount * amount * (3 - 2 * amount);
  }

  function contactOffset(star, control) {
    const tip = verticalLayout.matches ? .85 * Math.cos(star.pitch) : .7 * Math.cos(star.yaw);
    const radius = star.size * tip * Math.cos(star.roll);
    const speed = 2 * Math.hypot(star.x - control.x, star.y - control.y);
    return Math.max(.005, Math.min(.3, radius / Math.max(1, speed)));
  }

  function drawLink(link, time, index) {
    context.strokeStyle = 'rgb(255 143 80 / 44%)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(link.a.x, link.a.y);
    context.quadraticCurveTo(link.control.x, link.control.y, link.b.x, link.b.y);
    context.stroke();

    for (const [position, offset, radius] of dust) {
      const point = pointOnLink(link, position);
      const phase = position * 17 + index * 2;
      const distance = offset * (verticalLayout.matches ? .58 : 1);
      const x = point.x + (verticalLayout.matches ? distance : 0) + pointer.x * (3 + radius * 4);
      const y = point.y + (verticalLayout.matches ? 0 : distance) + pointer.y * (3 + radius * 4);
      const opacity = .28 + .16 * Math.sin(time * .54 + phase);
      context.fillStyle = `rgb(255 215 184 / ${opacity})`;
      context.beginPath();
      context.arc(x, y, radius, 0, 2 * Math.PI);
      context.fill();
    }
  }

  function drawPulse(links, progress) {
    const first = links[0];
    const last = links.at(-1);
    const fadeIn = contactOffset(first.a, first.control);
    const fadeOut = last.contact;
    let spark;
    for (let index = 16; index >= 0; index--) {
      const position = progress - index * .024;
      if (position < 0 || position >= links.length) continue;
      const segment = Math.floor(position);
      const point = pointOnLink(links[segment], position - segment);
      const strength = (1 - index / 17) ** 1.7 * smoothstep(position / fadeIn) * smoothstep((links.length - position) / fadeOut);
      context.fillStyle = `rgb(255 187 124 / ${strength})`;
      context.beginPath();
      context.arc(point.x, point.y, .8 + 2.3 * strength, 0, 2 * Math.PI);
      context.fill();
      if (index === 0) {
        glow(point.x, point.y, 32, .58 * strength);
        spark = point;
      }
    }

    if (backgroundGlow) {
      const secondsFromArrival = (progress - links.length + last.contact) * linkDuration;
      const light = smoothstep(progress / .28) * smoothstep(1 - secondsFromArrival / .32);
      if (light > 0) {
        const point = spark ?? last.b;
        backgroundGlow.style.transform = `translate3d(${point.x}px, ${point.y}px, 0) translate(-50%, -50%)`;
      }
      backgroundGlow.style.opacity = light.toFixed(3);
    }
  }

  function clearStepLight() {
    steps.forEach(step => step.style.removeProperty('--spark-light'));
  }

  function contactLight(progress, index, contact) {
    const elapsed = (progress - index + contact) * linkDuration;
    const rise = Math.max(.11, contact * linkDuration);
    const fade = .52;
    return smoothstep(elapsed / rise) * smoothstep((rise + fade - elapsed) / fade);
  }

  function draw(time, still = false) {
    const pulse = still ? -1 : (time % cycleDuration - .45) / linkDuration;
    const stars = anchors.map((anchor, index) => {
      const phase = 1.7 * index;
      return {
        ...anchor,
        x: anchor.x + (still ? 0 : 2.2 * Math.sin(time * .72 + phase)),
        y: anchor.y + (still ? 0 : 4 * Math.sin(time * .9 + phase)),
        yaw: .74 * Math.sin(time * .71 + phase) + .15 * pointer.x,
        pitch: .43 * Math.cos(time * .63 + phase) - .14 * pointer.y,
        roll: .23 * Math.sin(time * .51 + phase),
      };
    });
    const links = stars.slice(1).map((b, index) => {
      const a = stars[index];
      const bend = index % 2 ? 1 : -1;
      const control = {
        x: (a.x + b.x) / 2 + (verticalLayout.matches ? 10 * bend : 0),
        y: (a.y + b.y) / 2 + (verticalLayout.matches ? 0 : Math.min(36, width * .025) * bend),
      };
      return { a, b, control, contact: contactOffset(b, control) };
    });

    context.clearRect(0, 0, width, height);
    links.forEach((link, index) => drawLink(link, time, index));
    drawPulse(links, pulse);
    stars.forEach(({ x, y, size, yaw, pitch, roll }, index) => {
      const flare = contactLight(pulse, index, links[index - 1]?.contact ?? 0);
      glow(x, y, size * (1.52 + .45 * flare), .3 + .34 * flare);
      drawNodstarStar(context, x, y, size * (1 + .12 * flare), yaw, pitch, roll, starColor, .9 + .1 * flare);
      steps[index].style.setProperty('--spark-light', flare.toFixed(3));
      context.globalAlpha = 1;
    });
  }

  function render(now) {
    frame = 0;
    if (reduceMotion.matches) {
      draw(0, true);
      return;
    }
    if (!start) start = now;
    const elapsed = now - lastDraw;
    if (elapsed >= 15) {
      const blend = 1 - Math.exp(-Math.min(elapsed, 70) / 250);
      pointer.x += (target.x - pointer.x) * blend;
      pointer.y += (target.y - pointer.y) * blend;
      draw((now - start) / 1000);
      lastDraw = now;
    }
    schedule();
  }

  function schedule() {
    if (visible && anchors.length && !reduceMotion.matches && !frame) frame = requestAnimationFrame(render);
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    anchors = markers.map(marker => {
      const rect = marker.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2 - bounds.left,
        y: rect.top + rect.height / 2 - bounds.top,
        size: rect.width * .37,
      };
    });
    const resolution = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, Math.round(width * resolution));
    canvas.height = Math.max(1, Math.round(height * resolution));
    context.setTransform(resolution, 0, 0, resolution, 0, 0);
    draw(start ? (performance.now() - start) / 1000 : 0, reduceMotion.matches);
    track.classList.add('has-sky');
    schedule();
  }

  function resetPointer() {
    target.x = target.y = 0;
  }

  section.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduceMotion.matches) return;
    const bounds = section.getBoundingClientRect();
    target.x = 2 * (event.clientX - bounds.left) / bounds.width - 1;
    target.y = 2 * (event.clientY - bounds.top) / bounds.height - 1;
  }, { passive: true });
  section.addEventListener('pointerleave', resetPointer);
  reduceMotion.addEventListener('change', () => {
    cancelAnimationFrame(frame);
    frame = start = lastDraw = 0;
    pointer.x = pointer.y = 0;
    resetPointer();
    if (anchors.length) draw(0, reduceMotion.matches);
    schedule();
  });

  // Let the canvas share the section's reveal transform before measuring the stars.
  canvas.hidden = false;
  const layout = new ResizeObserver(resize);
  const prepare = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    prepare.disconnect();
    layout.observe(section);
  }, { rootMargin: '320px 0px' });
  prepare.observe(section);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) {
      cancelAnimationFrame(frame);
      frame = start = lastDraw = 0;
      resetPointer();
      clearStepLight();
      if (backgroundGlow) backgroundGlow.style.opacity = '0';
    }
    schedule();
  }, { threshold: .15 }).observe(track);
})();
