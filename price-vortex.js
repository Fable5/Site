function initPriceVortex(canvas, hole, reduceMotion) {
  const context = canvas.getContext('2d');
  if (!context) return null;

  const section = canvas.parentElement;
  const fullTurn = 2 * Math.PI;
  const colors = ['#80b8ee', '#b1c4de', '#e39d78', '#e8c3a2'];
  const hazeColors = ['57 104 188', '74 127 151', '187 92 62', '148 65 82'];
  const dust = Array.from({ length: 200 }, () => ({
    angle: Math.random() * fullTurn,
    offset: Math.random(),
    period: 5.5 + Math.random() * 8.5,
    size: .55 + Math.random() ** 2 * 1.15,
    opacity: .19 + Math.random() * .47,
    color: colors[Math.floor(Math.random() * colors.length)]
  }));
  const clouds = hazeColors.map(color => {
    const texture = document.createElement('canvas');
    texture.width = texture.height = 96;
    const brush = texture.getContext('2d');
    const gradient = brush.createRadialGradient(48, 48, 0, 48, 48, 48);
    gradient.addColorStop(0, `rgb(${color} / .72)`);
    gradient.addColorStop(.42, `rgb(${color} / .34)`);
    gradient.addColorStop(.76, `rgb(${color} / .08)`);
    gradient.addColorStop(1, `rgb(${color} / 0)`);
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 96, 96);
    return texture;
  });
  const streams = Array.from({ length: 16 }, (_, index) => ({
    texture: clouds[index % clouds.length],
    offset: (index * .618) % 1,
    angle: index * 2.4,
    period: 9.5 + index % 5 * 1.4
  }));

  let width = 0;
  let height = 0;
  let coreRadius = 0;
  let active = false;
  let visible = false;
  let frame = 0;
  let lastDraw = 0;
  let seconds = 0;

  function ease(edge0, edge1, value) {
    const fraction = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
    return fraction * fraction * (3 - 2 * fraction);
  }

  function flow(angle, progress) {
    const radius = .055 + 1.43 * (1 - Math.max(0, progress)) ** .78;
    const turn = angle - .94 * Math.log(radius);
    return {
      x: Math.cos(turn) * radius * width / 2,
      y: Math.sin(turn) * radius * height / 2
    };
  }

  function opacityAt(progress, x, y) {
    return ease(0, .14, progress) * ease(coreRadius * .76, coreRadius * 1.7, Math.hypot(x, y));
  }

  function draw() {
    const time = reduceMotion.matches ? 0 : seconds;
    const reveal = reduceMotion.matches ? 1 : .55 + .45 * ease(0, .8, time);
    const size = Math.min(width, height);
    context.clearRect(0, 0, width, height);
    context.save();
    context.translate(width / 2, height / 2);
    context.lineCap = 'round';

    // Overlapping, softly lit plumes make the field itself follow the inward flow.
    for (const stream of streams) {
      const phase = (stream.offset + time / stream.period) % 1;
      for (let i = 0; i < 6; i++) {
        const progress = phase - i * .035;
        const point = flow(stream.angle, progress);
        const opacity = opacityAt(progress, point.x, point.y);
        if (!opacity) continue;
        const previous = flow(stream.angle, progress - .025);
        const angle = Math.atan2(point.y - previous.y, point.x - previous.x);
        const length = size * (.28 - .14 * Math.max(0, progress));
        const thickness = size * (.105 - .06 * Math.max(0, progress));
        context.globalAlpha = reveal * opacity * (.24 - i * .029);
        context.save();
        context.translate(point.x, point.y);
        context.rotate(angle);
        context.drawImage(stream.texture, -length / 2, -thickness / 2, length, thickness);
        context.restore();
      }
    }

    const dustCount = Math.min(dust.length, Math.round(52 + width * height / 6600));
    for (let i = 0; i < dustCount; i++) {
      const star = dust[i];
      const progress = (star.offset + time / star.period) % 1;
      const head = flow(star.angle, progress);
      const tail = flow(star.angle, progress - .004 - star.size * .012);
      const opacity = reveal * star.opacity * opacityAt(progress, head.x, head.y);
      context.globalAlpha = opacity * .48;
      context.strokeStyle = star.color;
      context.lineWidth = star.size * .68;
      context.beginPath();
      context.moveTo(tail.x, tail.y);
      context.lineTo(head.x, head.y);
      context.stroke();

      context.globalAlpha = opacity;
      context.fillStyle = star.color;
      context.fillRect(head.x - star.size / 2, head.y - star.size / 2, star.size, star.size);
    }
    context.restore();
  }

  function tick(now) {
    if (!lastDraw) lastDraw = now;
    if (now - lastDraw >= 32) {
      seconds += Math.min(72, now - lastDraw) / 1000;
      lastDraw = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastDraw = 0;
    if (!active) return;

    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight) return;
    coreRadius = hole.clientWidth * .077;
    if (width !== nextWidth || height !== nextHeight) {
      width = nextWidth;
      height = nextHeight;
      const scale = Math.min(window.devicePixelRatio || 1, 1.35, 1520 / width);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    }
    draw();
    if (visible && !reduceMotion.matches) frame = requestAnimationFrame(tick);
  }

  new ResizeObserver(sync).observe(section);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(section);
  reduceMotion.addEventListener('change', sync);

  return {
    start() {
      seconds = 0;
      active = true;
      sync();
    },
    stop() {
      active = false;
      sync();
    }
  };
}
