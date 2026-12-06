(() => {
  'use strict';

  // Bézier outlines fitted to the original mark. The two arms are half-turns of one shape.
  const armOutline = sampleOutline([-277, -458], [
    [-224, -458, -168, -437, -126.5, -400],
    [157.5, -145.25],
    [172, -132, 180.5, -113, 180.5, -93],
    [180.5, -55, 149.5, -24, 111.5, -24],
    [94, -24, 78, -30.5, 64.5, -41.5],
    [-47.5, -141.25],
    [-186.5, -2],
    [-201, 12.5, -224.5, 12.5, -239, -2],
    [-253.5, -16.5, -253.5, -40, -239, -54.5],
    [-102, -191.25],
    [-212.5, -291.25],
    [-235, -311, -259, -321.5, -277, -320],
    [-314, -317, -338, -275, -338, -229],
    [-338, 379],
    [-338, 417, -369, 448, -407, 448],
    [-445.5, 448, -476.5, 417, -476.5, 379],
    [-476.5, -217],
    [-476.5, -362, -392, -458, -277, -458],
  ]);
  const starOutline = sampleOutline([0, -61], [
    [11, -34, 33, -12, 61, 0],
    [33, 12, 11, 34, 0, 61],
    [-11, 34, -33, 12, -61, 0],
    [-33, -12, -11, -34, 0, -61],
  ]);

  const stage = document.querySelector('.hero-visual');
  const canvas = stage?.querySelector('.hero-scene');
  const guide = stage?.querySelector('.hero-orbit-guide');
  const effects = stage?.querySelector('.hero-scene-effects');
  const context = canvas?.getContext('2d');
  const guideContext = guide?.getContext('2d');
  const effectContext = effects?.getContext('2d');
  if (!context || !guideContext || !effectContext) return;

  const fallback = stage.querySelector('.hero-mark-preview');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const fullTurn = Math.PI * 2;
  const camera = 3050;
  let size = 0;
  let pixelRatio = 1;
  let progress = 0;
  let animationFrame = 0;
  let startedAt;
  let restingFrame;

  const solids = [
    makeSolid(armOutline, {
      depth: 86, bevel: 7, spread: [-52, -124],
      faceColors: ['#fffae6', '#ece9d4', '#b9c3aa'],
      wall: [120, 133, 107], rim: [215, 221, 193],
    }),
    makeSolid(armOutline.map(([x, y]) => [-x, -y]), {
      depth: 86, bevel: 7, spread: [52, 124],
      faceColors: ['#dfebcf', '#b0c5a9', '#7b9b84'],
      wall: [71, 108, 86], rim: [166, 192, 155],
    }),
    makeSolid(starOutline, {
      depth: 31, bevel: 3, spread: [0, 0],
      faceColors: ['#fff8c4', '#e9e9a1', '#b9c484'],
      wall: [135, 139, 75], rim: [226, 232, 153],
    }),
  ];

  const starCues = [
    [0, 1, 0], [.12, 1.17, .22], [.23, 1.35, .50], [.34, 1.60, .85],
    [.45, 1.53, .58], [.58, 1.70, 1], [.68, 1.55, .66], [.75, 1.60, .88], [1, 1, 0],
  ];

  function sampleOutline(start, commands) {
    const points = [start];
    for (const command of commands) {
      if (command.length === 2) {
        points.push(command);
        continue;
      }

      const [x0, y0] = points[points.length - 1];
      const [x1, y1, x2, y2, x3, y3] = command;
      const length = Math.hypot(x1 - x0, y1 - y0)
        + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
      const chord = Math.hypot(x3 - x0, y3 - y0);
      const steps = 3 + Math.ceil(Math.sqrt(length * Math.max(0, length - chord)) / 7);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        points.push([
          u ** 3 * x0 + 3 * u ** 2 * t * x1 + 3 * u * t ** 2 * x2 + t ** 3 * x3,
          u ** 3 * y0 + 3 * u ** 2 * t * y1 + 3 * u * t ** 2 * y2 + t ** 3 * y3,
        ]);
      }
    }

    return points.slice(0, -1);
  }

  function makeSolid(outline, material) {
    // All outlines are clockwise in screen coordinates. Inset the front to form the bevel.
    const normals = outline.map(([x, y], i) => {
      const [nextX, nextY] = outline[(i + 1) % outline.length];
      const length = Math.hypot(nextX - x, nextY - y);
      return [(nextY - y) / length, (x - nextX) / length];
    });
    const face = outline.map(([x, y], i) => {
      const [ax, ay] = normals[(i + outline.length - 1) % outline.length];
      const [bx, by] = normals[i];
      const amount = material.bevel / Math.max(.65, 1 + ax * bx + ay * by);
      return [x - (ax + bx) * amount, y - (ay + by) * amount];
    });
    const center = outline.reduce(([x, y], point) => [x + point[0], y + point[1]], [0, 0])
      .map((coordinate) => coordinate / outline.length);
    return { ...material, outline, face, normals, center };
  }

  function ease(t) {
    return (1 - Math.cos(Math.PI * t)) / 2;
  }

  function pulseAt(time) {
    const right = starCues.findIndex(([moment]) => moment >= time);
    if (right <= 0) return { scale: 1, glow: 0 };
    const [start, startScale, startGlow] = starCues[right - 1];
    const [end, endScale, endGlow] = starCues[right];
    const mix = ease((time - start) / (end - start));
    return {
      scale: startScale + (endScale - startScale) * mix,
      glow: startGlow + (endGlow - startGlow) * mix,
    };
  }

  function rgb(color, light) {
    const channels = color.map((component) => Math.min(255, Math.round(component * light)));
    return 'rgb(' + channels.join(' ') + ')';
  }

  function appendOutline(target, points) {
    target.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) target.lineTo(points[i].x, points[i].y);
    target.closePath();
  }

  function trace(points, target = context) {
    target.beginPath();
    appendOutline(target, points);
  }

  function tilt(pitch, yaw) {
    const pitchSin = Math.sin(pitch), pitchCos = Math.cos(pitch);
    const yawSin = Math.sin(yaw), yawCos = Math.cos(yaw);
    return (x, y, z) => {
      const depth = y * pitchSin + z * pitchCos;
      return {
        x: x * yawCos + depth * yawSin,
        y: y * pitchCos - z * pitchSin,
        z: depth * yawCos - x * yawSin,
      };
    };
  }

  function project(point) {
    const scale = size / 1530 * camera / (camera - point.z);
    return { x: size / 2 + point.x * scale, y: size / 2 + point.y * scale };
  }

  function placeSolid(solid, view, angle, spread, depthOffset, scale) {
    const sine = Math.sin(angle), cosine = Math.cos(angle);
    const offsetX = solid.spread[0] * spread, offsetY = solid.spread[1] * spread;
    const point = ([x, y], z) => {
      x = x * scale + offsetX;
      y = y * scale + offsetY;
      return view(x * cosine - y * sine, x * sine + y * cosine, z + depthOffset);
    };
    const normal = ([x, y], z) => view(x * cosine - y * sine, x * sine + y * cosine, z);
    return { point, normal };
  }

  function projectSolid(solid, view, angle, spread, depthOffset, scale) {
    const { point, normal } = placeSolid(solid, view, angle, spread, depthOffset, scale);
    const front = solid.depth / 2;
    const back = solid.outline.map((vertex) => point(vertex, -front));
    const shoulder = solid.outline.map((vertex) => point(vertex, front - solid.bevel));
    const face = solid.face.map((vertex) => point(vertex, front));
    return { solid, back, shoulder, face, normal, z: point(solid.center, 0).z };
  }

  function drawSolid(model, glow) {
    const { solid, back, shoulder, face, normal } = model;
    const rear = back.map(project);
    const edge = shoulder.map(project);
    const surface = face.map(project);

    trace(rear);
    context.fillStyle = rgb(solid.wall, .72);
    context.fill();

    const panels = [];
    function addPanel(viewPoints, screenPoints, direction, material, base) {
      if (direction.z < -.02) return;
      const light = Math.max(0, -.38 * direction.x - .59 * direction.y + .71 * direction.z);
      const shade = Math.round(light * 20) / 20;
      panels.push({
        points: screenPoints,
        z: viewPoints.reduce((sum, point) => sum + point.z, 0) / viewPoints.length,
        fill: rgb(material, base + .4 * shade),
      });
    }

    solid.normals.forEach((side, i) => {
      const j = (i + 1) % solid.normals.length;
      addPanel([back[i], back[j], shoulder[j], shoulder[i]], [rear[i], rear[j], edge[j], edge[i]], normal(side, 0), solid.wall, .71);
      addPanel([shoulder[i], shoulder[j], face[j], face[i]], [edge[i], edge[j], surface[j], surface[i]], normal(side, .76), solid.rim, .83);
    });

    panels.sort((a, b) => a.z - b.z);
    fillPanels(panels, solid.wall);

    const xs = surface.map((point) => point.x), ys = surface.map((point) => point.y);
    const gradient = context.createLinearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    gradient.addColorStop(0, solid.faceColors[0]);
    gradient.addColorStop(.47, solid.faceColors[1]);
    gradient.addColorStop(1, solid.faceColors[2]);
    trace(surface);
    context.fillStyle = gradient;
    context.fill();
    if (glow > 0) {
      context.fillStyle = 'rgba(255, 255, 214, ' + (.43 * glow) + ')';
      context.fill();
    }
    context.lineWidth = size * .0014;
    context.strokeStyle = '#fff9df5c';
    context.stroke();
  }

  function fillPanels(panels, wall) {
    const silhouette = new Path2D();
    const layers = new Map();
    for (const { points, fill } of panels) {
      appendOutline(silhouette, points);
      if (!layers.has(fill)) layers.set(fill, new Path2D());
      appendOutline(layers.get(fill), points);
    }

    // The base closes antialiasing gaps between adjacent shades.
    context.fillStyle = rgb(wall, .85);
    context.fill(silhouette);
    for (const [fill, path] of layers) {
      context.fillStyle = fill;
      context.fill(path);
    }
  }

  function drawGuide() {
    const view = tilt(.23, -.33);
    const radius = 575;
    const guidePoint = (angle, distance) => project(view(
      Math.cos(angle) * distance, Math.sin(angle) * distance, -68,
    ));

    guideContext.beginPath();
    for (let i = 0; i <= 96; i++) {
      const point = guidePoint(i / 96 * fullTurn, radius);
      if (i === 0) guideContext.moveTo(point.x, point.y);
      else guideContext.lineTo(point.x, point.y);
    }
    guideContext.closePath();
    guideContext.strokeStyle = '#acc9aa59';
    guideContext.lineWidth = 1;
    guideContext.stroke();

    guideContext.beginPath();
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * fullTurn;
      const from = guidePoint(angle, radius + 10);
      const to = guidePoint(angle, radius + (i % 3 === 0 ? 35 : 22));
      guideContext.moveTo(from.x, from.y);
      guideContext.lineTo(to.x, to.y);
    }
    guideContext.strokeStyle = '#c4dfae6b';
    guideContext.stroke();
  }

  function drawGlow(view, strength) {
    const position = project(view(0, 0, 14));
    const radius = size * (.105 + .045 * strength);
    const glow = effectContext.createRadialGradient(position.x, position.y, 0, position.x, position.y, radius);
    glow.addColorStop(0, 'rgba(248, 255, 186, ' + (.18 + .4 * strength) + ')');
    glow.addColorStop(.4, 'rgba(206, 229, 129, ' + (.045 + .23 * strength) + ')');
    glow.addColorStop(1, 'rgba(197, 220, 125, 0)');
    effectContext.fillStyle = glow;
    effectContext.fillRect(position.x - radius, position.y - radius, 2 * radius, 2 * radius);
  }

  function poseAt(time) {
    const spread = ease(Math.min(time / .24, (1 - time) / .24, 1));
    const angle = fullTurn * ease(time);
    const lift = 68 * spread * Math.sin(angle + .65);
    const view = tilt(.23 + .10 * spread * Math.sin(angle), -.33 + .15 * spread * Math.sin(angle + .4));
    return { spread, angle, lift, view };
  }

  function drawTrails(time) {
    const opacity = .22 * Math.sin(Math.PI * time) ** 2;
    if (opacity < .01) return;

    // Sample earlier poses along the orbit so the blur follows the arms' direction.
    for (let sample = 3; sample >= 1; sample--) {
      const { view, angle, spread, lift } = poseAt(Math.max(0, time - sample * .0045));
      effectContext.globalAlpha = opacity * (4 - sample) / 3;
      for (let i = 0; i < 2; i++) {
        const solid = solids[i];
        const { point } = placeSolid(solid, view, angle, spread, i === 0 ? lift : -lift, 1);
        const depth = solid.depth / 2 - solid.bevel;
        const outline = solid.outline.map((vertex) => project(point(vertex, depth)));
        trace(outline, effectContext);
        effectContext.fillStyle = solid.faceColors[1];
        effectContext.fill();
      }
    }
    effectContext.globalAlpha = 1;
  }

  function drawEffects(bodies, view, time, glow) {
    // Keep the same shadow in flight and at rest. Blur the combined silhouette once.
    effectContext.clearRect(0, 0, size, size);
    drawGlow(view, glow);
    effectContext.save();
    effectContext.translate(0, size * .015);
    effectContext.fillStyle = '#071a1180';
    effectContext.filter = 'blur(' + (effects.width * .012) + 'px)';
    effectContext.beginPath();
    for (const { model } of bodies) {
      appendOutline(effectContext, model.back.map(project));
    }
    effectContext.fill();
    effectContext.restore();
    drawTrails(time);
  }

  function draw(time) {
    context.clearRect(0, 0, size, size);
    const { view, angle, spread, lift } = poseAt(time);
    const star = pulseAt(time);

    const bodies = [
      { model: projectSolid(solids[0], view, angle, spread, lift, 1), glow: 0 },
      { model: projectSolid(solids[1], view, angle, spread, -lift, 1), glow: 0 },
      { model: projectSolid(solids[2], view, 0, 0, 19 * star.glow, star.scale), glow: star.glow },
    ];

    drawEffects(bodies, view, time, star.glow);
    for (const body of bodies.sort((a, b) => a.model.z - b.model.z)) {
      drawSolid(body.model, body.glow);
    }
  }

  function setSceneResolution(resolution) {
    canvas.width = canvas.height = resolution;
    const scale = resolution / size;
    context.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function prepareFlight() {
    const flightResolution = Math.round(Math.max(size, Math.min(720, size * 1.4)));
    setSceneResolution(flightResolution);
  }

  function resize() {
    const width = Math.round(stage.getBoundingClientRect().width);
    const ratio = Math.min(2.5, Math.max(1.75, window.devicePixelRatio || 1));
    if (!width || (width === size && ratio === pixelRatio)) return;
    size = width;
    pixelRatio = ratio;
    const resolution = Math.round(size * pixelRatio);
    effects.width = effects.height = Math.max(1, Math.round(size * .25));
    const effectScale = effects.width / size;
    effectContext.setTransform(effectScale, 0, 0, effectScale, 0, 0);
    guide.width = guide.height = resolution;
    const scale = resolution / size;
    guideContext.setTransform(scale, 0, 0, scale, 0, 0);
    drawGuide();
    if (progress > 0 && progress < 1) {
      restingFrame = undefined;
      prepareFlight();
      draw(progress);
      return;
    }

    setSceneResolution(resolution);
    draw(0);
    if (progress === 1 || reduceMotion.matches) return;
    restingFrame = {
      logo: context.getImageData(0, 0, canvas.width, canvas.height),
      effects: effectContext.getImageData(0, 0, effects.width, effects.height),
    };
    paintRestingFrame();
  }

  function paintRestingFrame() {
    context.putImageData(restingFrame.logo, 0, 0);
    effectContext.putImageData(restingFrame.effects, 0, 0);
  }

  function restoreRestingFrame() {
    setSceneResolution(Math.round(size * pixelRatio));
    if (restingFrame) paintRestingFrame();
    else draw(0);
    restingFrame = undefined;
  }

  function animate(now) {
    startedAt ??= now;
    const next = Math.min(1, Math.max(0, (now - startedAt - 250) / 2350));
    if (next === 1) {
      restoreRestingFrame();
      stage.classList.add('is-floating');
    } else if (next !== progress) {
      if (progress === 0) prepareFlight();
      draw(next);
    }
    progress = next;
    animationFrame = progress < 1 ? requestAnimationFrame(animate) : 0;
  }

  resize();
  if (!size) return;
  guide.hidden = false;
  effects.hidden = false;
  canvas.hidden = false;
  fallback.setAttribute('hidden', '');
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(stage);
  } else {
    window.addEventListener('resize', resize);
  }

  if (!reduceMotion.matches) animationFrame = requestAnimationFrame(animate);
  reduceMotion.addEventListener('change', (event) => {
    if (!event.matches || !animationFrame) return;
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    progress = 1;
    restoreRestingFrame();
  });
})();
