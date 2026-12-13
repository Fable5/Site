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

  const hero = document.querySelector('.hero');
  if (!hero || typeof Path2D !== 'function') return;

  const header = document.querySelector('.site-top');
  const art = hero.querySelector('.hero-art');
  const copy = hero.querySelector('.hero-copy');
  const stage = hero.querySelector('.hero-visual');
  const wordPlane = hero.querySelector('.hero-words');
  const words = [...wordPlane.querySelectorAll('.hero-word')];
  const finalWord = words.at(-1);
  const canvas = stage.querySelector('.hero-scene');
  const guide = stage.querySelector('.hero-orbit-guide');
  const effects = stage.querySelector('.hero-scene-effects');
  const context = canvas.getContext('2d');
  const guideContext = guide.getContext('2d');
  const effectContext = effects.getContext('2d');
  if (!context || !guideContext || !effectContext) return;

  const fallback = stage.querySelector('.hero-mark-preview');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const desktopLayout = matchMedia('(width > 800px), (min-width: 480px) and (max-height: 540px)');
  const fullTurn = Math.PI * 2;
  const focalLength = 3050;
  const startingYaw = -.42;
  const introStarted = performance.now();
  const introDuration = 1280;
  const firstWordCenter = 2450;
  const wordInterval = 1300;
  const orbitStart = firstWordCenter - wordInterval;
  const orbitEnd = firstWordCenter + (words.length - 1) * wordInterval;
  const orbitDuration = orbitEnd - orbitStart;
  const settleTail = 380;
  const settleStart = orbitEnd - settleTail;
  const settleDuration = settleTail * 2;
  const playbackDuration = settleStart + settleDuration;
  const pointer = { x: 0, y: 0 };
  const pointerTarget = { x: 0, y: 0 };
  let lastFrameTime = introStarted;
  let size = 0;
  let pixelRatio = 0;
  let progress;
  let skyTurn = 0;
  let introProgress;
  let animationFrame = 0;

  const accent = '223 105 41';
  const solids = [
    makeSolid(armOutline, {
      depth: 86, bevel: 7, spread: [-52, -124],
      faceColors: ['#fff', '#e6e6e6', '#adadad'],
      wall: [124, 124, 124], rim: [221, 221, 221],
    }),
    makeSolid(armOutline.map(([x, y]) => [-x, -y]), {
      depth: 86, bevel: 7, spread: [52, 124],
      faceColors: ['#d3d3d3', '#a7a7a7', '#777'],
      wall: [74, 74, 74], rim: [174, 174, 174],
    }),
    makeSolid(starOutline, {
      depth: 31, bevel: 3, spread: [0, 0],
      faceColors: ['#fff5ee', '#ff995e', `rgb(${accent})`],
      wall: [146, 63, 23], rim: [255, 160, 105],
    }),
  ];

  // The lens returns to the establishing shot after one full orbit.
  const frontPose = { pitch: .12, roll: -.05, distance: 3370, x: 0, y: .015, spread: 0, lift: 0 };
  const cameraPoses = [
    frontPose,
    { pitch: .07, roll: .04, distance: 3070, x: .018, y: -.027, spread: .13, lift: 18 },
    { pitch: -.15, roll: .11, distance: 3000, x: -.024, y: -.012, spread: .22, lift: 29 },
    { pitch: .20, roll: -.09, distance: 3010, x: .017, y: .031, spread: .11, lift: -17 },
    frontPose,
  ];

  const starCues = [
    [0, 1, .08], [.16, 1.08, .38], [.34, 1.25, .65], [.52, 1.11, .38],
    [.67, 1.37, .82], [.84, 1.15, .55], [1, 1, .18],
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
    // All outlines are clockwise in screen coordinates. Inset both caps for their bevels.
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

  function clampUnit(value) {
    return Math.max(0, Math.min(1, value));
  }

  function pulseAt(time) {
    const right = starCues.findIndex(([moment]) => moment >= time);
    if (right <= 0) return { scale: starCues[0][1], glow: starCues[0][2] };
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

  function moveCamera(view, distance, horizontal, vertical) {
    if (horizontal === 0 && vertical === 0) return { view, distance };

    // Displace the camera in its own axes, then keep it aimed at the scene origin.
    const depth = Math.hypot(vertical, distance);
    const aim = tilt(Math.atan2(vertical, distance), -Math.atan2(horizontal, depth));
    return {
      aim,
      view(x, y, z) {
        const point = view(x, y, z);
        return aim(point.x, point.y, point.z);
      },
      distance: Math.hypot(horizontal, depth),
    };
  }

  function perspective(distance, x, y) {
    const centerX = size * (.5 + x);
    const centerY = size * (.5 + y);
    const focalScale = size * focalLength / 1530;
    return {
      project(point) {
        const scale = focalScale / (distance - point.z);
        return { x: centerX + point.x * scale, y: centerY + point.y * scale };
      },
      facesCamera(point, normal) {
        return (distance - point.z) * normal.z - point.x * normal.x - point.y * normal.y > 0;
      },
    };
  }

  function projectWordPlane(camera, baseDistance, lensX, lensY) {
    if (!camera.aim) return 'none';

    const depth = 1100;
    const planeDistance = baseDistance + depth;
    const focalPixels = size * focalLength / 1530;
    const unitsPerPixel = planeDistance / focalPixels;
    const { aim } = camera;
    const origin = aim(-lensX * unitsPerPixel, -lensY * unitsPerPixel, -depth);
    const horizontal = aim(unitsPerPixel, 0, 0);
    const vertical = aim(0, unitsPerPixel, 0);
    // Keep the text's normal layout at rest and project it from behind the logo as the camera moves.
    const column = (point, w) => [
      (focalPixels * point.x + lensX * w) / planeDistance,
      (focalPixels * point.y + lensY * w) / planeDistance,
      0,
      w / planeDistance,
    ];
    return 'matrix3d(' + [
      ...column(horizontal, -horizontal.z), ...column(vertical, -vertical.z),
      0, 0, 1, 0, ...column(origin, camera.distance - origin.z),
    ].join(',') + ')';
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
    const halfDepth = solid.depth / 2;
    const shoulderDepth = halfDepth - solid.bevel;
    const ring = (outline, depth) => outline.map((vertex) => point(vertex, depth));
    return {
      solid, normal, z: point(solid.center, 0).z,
      front: ring(solid.face, halfDepth), frontEdge: ring(solid.outline, shoulderDepth),
      back: ring(solid.face, -halfDepth), backEdge: ring(solid.outline, -shoulderDepth),
    };
  }

  function drawSolid(model, glow, camera) {
    const { solid, back, front, backEdge, frontEdge, normal } = model;
    const { project, facesCamera } = camera;
    const rear = back.map(project), rearShoulder = backEdge.map(project);
    const face = front.map(project), frontShoulder = frontEdge.map(project);

    const panels = [];
    function addPanel(viewPoints, screenPoints, direction, material, base) {
      if (!facesCamera(viewPoints[0], direction)) return;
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
      addPanel([backEdge[i], backEdge[j], frontEdge[j], frontEdge[i]],
        [rearShoulder[i], rearShoulder[j], frontShoulder[j], frontShoulder[i]], normal(side, 0), solid.wall, .71);
      addPanel([frontEdge[i], frontEdge[j], front[j], front[i]],
        [frontShoulder[i], frontShoulder[j], face[j], face[i]], normal(side, .76), solid.rim, .83);
      addPanel([backEdge[i], backEdge[j], back[j], back[i]],
        [rearShoulder[i], rearShoulder[j], rear[j], rear[i]], normal(side, -.76), solid.rim, .83);
    });

    panels.sort((a, b) => a.z - b.z);
    fillPanels(panels, solid.wall);

    let surface;
    if (facesCamera(front[0], normal([0, 0], 1))) surface = face;
    else if (facesCamera(back[0], normal([0, 0], -1))) surface = rear;
    else return;

    const xs = surface.map((point) => point.x), ys = surface.map((point) => point.y);
    const gradient = context.createLinearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    gradient.addColorStop(0, solid.faceColors[0]);
    gradient.addColorStop(.47, solid.faceColors[1]);
    gradient.addColorStop(1, solid.faceColors[2]);
    trace(surface);
    context.fillStyle = gradient;
    context.fill();
    if (glow > 0) {
      context.fillStyle = `rgb(255 255 255 / ${.43 * glow})`;
      context.fill();
    }
    context.lineWidth = size * .0014;
    context.strokeStyle = '#ffffff5c';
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

  function drawGuide(view, project, time, intro) {
    guideContext.clearRect(0, 0, size, size);
    const radius = 470 + 120 * ease(intro);
    const guidePoint = (angle, distance, bank = 0) => {
      const vertical = Math.sin(angle) * distance;
      return project(view(Math.cos(angle) * distance, vertical * Math.cos(bank),
        vertical * Math.sin(bank) - 78));
    };

    function orbit(radius, bank, color) {
      const segments = 144;
      guideContext.beginPath();
      const first = guidePoint(0, radius, bank);
      guideContext.moveTo(first.x, first.y);
      for (let i = 1; i < segments; i++) {
        const point = guidePoint(fullTurn * i / segments, radius, bank);
        guideContext.lineTo(point.x, point.y);
      }
      guideContext.closePath();
      guideContext.strokeStyle = color;
      guideContext.stroke();
    }

    guideContext.lineWidth = 1;
    guideContext.lineJoin = 'round';
    guideContext.lineCap = 'round';
    orbit(radius, 0, '#ffffff59');
    orbit(radius + 72, -.24, '#ffffff32');

    guideContext.beginPath();
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * fullTurn;
      const from = guidePoint(angle, radius + 10);
      const to = guidePoint(angle, radius + (i % 3 === 0 ? 35 : 22));
      guideContext.moveTo(from.x, from.y);
      guideContext.lineTo(to.x, to.y);
    }
    guideContext.strokeStyle = '#ffffff6b';
    guideContext.stroke();

    const marker = guidePoint(2.4 + time * fullTurn, radius);
    guideContext.beginPath();
    guideContext.arc(marker.x, marker.y, Math.max(2, size * .004), 0, fullTurn);
    guideContext.fillStyle = `rgb(${accent})`;
    guideContext.fill();
  }

  function drawGlow(view, project, strength) {
    const position = project(view(0, 0, 14));
    const radius = size * (.105 + .045 * strength);
    const glow = effectContext.createRadialGradient(position.x, position.y, 0, position.x, position.y, radius);
    glow.addColorStop(0, `rgb(${accent} / ${.18 + .4 * strength})`);
    glow.addColorStop(.4, `rgb(${accent} / ${.045 + .23 * strength})`);
    glow.addColorStop(1, 'transparent');
    effectContext.fillStyle = glow;
    effectContext.fillRect(position.x - radius, position.y - radius, 2 * radius, 2 * radius);
  }

  function poseAt(time, intro) {
    const chapters = cameraPoses.length - 1;
    const position = time * chapters;
    const index = Math.min(chapters - 1, Math.floor(position));
    const before = cameraPoses[Math.max(0, index - 1)];
    const start = cameraPoses[index];
    const end = cameraPoses[index + 1];
    const after = cameraPoses[Math.min(chapters, index + 2)];
    const amount = position - index;
    const interpolate = (key) => {
      const a = before[key], b = start[key], c = end[key], d = after[key];
      return b + .5 * amount * (c - a + amount *
        (2 * a - 5 * b + 4 * c - d + amount * (3 * b - a - 3 * c + d)));
    };
    const approach = 1 - ease(intro);
    const pitch = interpolate('pitch') + approach * .24;
    const yaw = startingYaw + fullTurn * time;
    const distance = interpolate('distance') + approach * 3300;
    const x = interpolate('x');
    const y = interpolate('y') + approach * .07;
    const camera = moveCamera(tilt(pitch, yaw), distance,
      pointer.x * distance * .13, pointer.y * distance * .09);
    return {
      view: camera.view,
      angle: interpolate('roll') - approach * .18,
      spread: interpolate('spread'),
      lift: interpolate('lift'),
      camera: perspective(camera.distance, x, y),
      wordTransform: projectWordPlane(camera, distance, size * x, size * y),
    };
  }

  function drawEffects(bodies, view, project, glow) {
    effectContext.clearRect(0, 0, size, size);
    drawGlow(view, project, glow);
    effectContext.save();
    effectContext.translate(0, size * .015);
    effectContext.fillStyle = '#00000080';
    effectContext.filter = 'blur(' + (effects.width * .012) + 'px)';
    effectContext.beginPath();
    for (const { model } of bodies) {
      appendOutline(effectContext, model.backEdge.map(project));
    }
    effectContext.fill();
    effectContext.restore();
  }

  function draw(time, intro) {
    context.clearRect(0, 0, size, size);
    const { view, angle, spread, lift, camera, wordTransform } = poseAt(time, intro);
    wordPlane.style.setProperty('--word-plane-transform', wordTransform);
    const star = pulseAt(time);

    const bodies = [
      { model: projectSolid(solids[0], view, angle, spread, lift, 1), glow: 0 },
      { model: projectSolid(solids[1], view, angle, spread, -lift, 1), glow: 0 },
      { model: projectSolid(solids[2], view, angle, 0, 19 * star.glow, star.scale), glow: star.glow },
    ];

    drawGuide(view, camera.project, time, intro);
    drawEffects(bodies, view, camera.project, star.glow);
    for (const body of bodies.sort((a, b) => a.model.z - b.model.z)) {
      drawSolid(body.model, body.glow, camera);
    }
  }

  function fitCanvas(target, drawingContext, ratio) {
    const resolution = Math.max(1, Math.round(size * ratio));
    target.width = target.height = resolution;
    const scale = resolution / size;
    drawingContext.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function timelineAt(elapsed) {
    let orbitTime = elapsed;
    if (elapsed > settleStart) {
      // The final camera speed eases from its current rate to zero.
      const settling = clampUnit((elapsed - settleStart) / settleDuration);
      orbitTime = settleStart + settleTail * (settling + Math.sin(Math.PI * settling) / Math.PI);
    }
    const time = clampUnit((orbitTime - orbitStart) / orbitDuration);
    const frequency = fullTurn * words.length;
    const phase = time * frequency;
    // Keep enough motion at each word's center for the orbit to read as one move.
    const slowed = time - (4 * Math.sin(phase) - .5 * Math.sin(2 * phase)) / (3 * frequency);
    return .27 * time + .73 * slowed;
  }

  function skyTurnAt(elapsed, wordTurn) {
    const time = clampUnit((elapsed - orbitStart) / (playbackDuration - orbitStart));
    const ramp = .14;
    const fromEdge = Math.min(time, 1 - time);
    // Ease into the turn and out of it, with a steady camera speed between the ramps.
    const distance = fromEdge < ramp
      ? (fromEdge - Math.sin(Math.PI * fromEdge / ramp) * ramp / Math.PI) / 2
      : fromEdge - ramp / 2;
    const turn = distance / (1 - ramp);
    const steadyTurn = time <= .5 ? turn : 1 - turn;
    // Keep the slowdowns at each word while easing the sky's speed changes.
    return steadyTurn + .6 * (wordTurn - steadyTurn);
  }

  function revealWords(turn) {
    const position = turn * words.length;
    words.forEach((word, index) => {
      const offset = Math.max(-1, Math.min(1, index + 1 - position));
      const distance = Math.abs(offset);
      const opacity = 1 - ease(clampUnit((distance - .14) / .60));
      word.style.setProperty('--word-opacity', opacity);
      word.style.setProperty('--word-x', offset * 78 + 'vw');
      word.style.setProperty('--word-y', offset * 15 + 'svh');
      word.style.setProperty('--word-angle', offset * -29 + 'deg');
      word.style.setProperty('--word-scale', 1 + .14 * distance);
    });
  }

  function followPointer(now, reduced) {
    const frameTime = Math.max(0, Math.min(32, now - lastFrameTime));
    lastFrameTime = now;
    const blend = reduced ? 1 : 1 - Math.exp(-frameTime / 110);
    const approach = (current, target) => {
      const next = current + (target - current) * blend;
      return Math.abs(target - next) < .001 ? target : next;
    };
    const x = approach(pointer.x, pointerTarget.x);
    const y = approach(pointer.y, pointerTarget.y);
    const changed = x !== pointer.x || y !== pointer.y;
    pointer.x = x;
    pointer.y = y;
    return changed;
  }

  function render(now = performance.now()) {
    animationFrame = 0;
    const width = stage.clientWidth;
    if (!width) return;

    const ratio = Math.min(1.65, window.devicePixelRatio || 1);
    const resized = width !== size || ratio !== pixelRatio;
    if (resized) {
      size = width;
      pixelRatio = ratio;
      fitCanvas(canvas, context, pixelRatio);
      // The guide is stretched with the logo after the intro.
      fitCanvas(guide, guideContext, pixelRatio * 1.5);
      fitCanvas(effects, effectContext, .35);
    }

    const elapsed = Math.min(playbackDuration, now - introStarted);
    const reduced = reduceMotion.matches;
    const intro = reduced ? 1 : clampUnit(elapsed / introDuration);
    const next = reduced ? 0 : timelineAt(elapsed);
    const orbitChanged = next !== progress;
    const pointerChanged = followPointer(now, reduced);
    const pointerInMotion = pointer.x !== pointerTarget.x || pointer.y !== pointerTarget.y;

    if (resized || orbitChanged || intro !== introProgress || pointerChanged) {
      progress = next;
      introProgress = intro;
      draw(progress, introProgress);
      if (!reduced && orbitChanged) revealWords(progress);
    }
    const nextSkyTurn = reduced ? 0 : skyTurnAt(elapsed, next);
    if (nextSkyTurn !== skyTurn) {
      skyTurn = nextSkyTurn;
      hero.dispatchEvent(new CustomEvent('hero-orbit', { detail: skyTurn }));
    }
    if (!reduced && (elapsed < playbackDuration || pointerInMotion)) scheduleRender();
    const finished = !reduced && elapsed === playbackDuration;
    hero.classList.toggle('is-settled', finished);
    stage.classList.toggle('is-floating', finished);
    header?.classList.toggle('is-revealed', finished);

    if (canvas.hidden) {
      guide.hidden = false;
      effects.hidden = false;
      canvas.hidden = false;
      fallback.setAttribute('hidden', '');
    }
  }

  function scheduleRender() {
    if (!animationFrame) animationFrame = requestAnimationFrame(render);
  }

  function fitSettledArt() {
    if (!desktopLayout.matches || !stage.clientWidth) return;

    const style = getComputedStyle(art);
    const offset = parseFloat(style.getPropertyValue('--settled-art-offset')) / 100;
    const artScale = Number(style.getPropertyValue('--settled-art-scale'));
    const center = art.clientWidth * (.5 + offset);
    const leftRoom = center - copy.clientWidth - 16;
    const rightRoom = art.clientWidth - center - 16;
    const room = 2 * Math.min(leftRoom, rightRoom);
    const maxLogoSpan = Math.min(room, art.clientHeight * .88);
    // The projected mark occupies roughly two thirds of its square canvas.
    const markSpan = stage.clientWidth * artScale * .66;
    const logoZoom = Math.max(1, Math.min(1.5, maxLogoSpan / markSpan));
    stage.style.setProperty('--settled-logo-zoom', logoZoom.toFixed(3));

    const wordSpan = finalWord.offsetWidth * artScale;
    const wordZoom = Math.min(logoZoom, room / wordSpan);
    finalWord.style.setProperty('--settled-word-zoom', wordZoom.toFixed(3));
  }

  function resizeScene() {
    fitSettledArt();
    scheduleRender();
  }

  function resetPointer() {
    if (pointerTarget.x === 0 && pointerTarget.y === 0) return;
    pointerTarget.x = pointerTarget.y = 0;
    scheduleRender();
  }

  function updateMotion() {
    hero.classList.toggle('has-hero-animation', !reduceMotion.matches);
    header?.classList.toggle('has-intro-reveal', !reduceMotion.matches);
    if (reduceMotion.matches) resetPointer();
  }

  updateMotion();
  fitSettledArt();
  render();

  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reduceMotion.matches) return;
    const bounds = hero.getBoundingClientRect();
    pointerTarget.x = 2 * clampUnit((event.clientX - bounds.left) / bounds.width) - 1;
    pointerTarget.y = 2 * clampUnit((event.clientY - bounds.top) / bounds.height) - 1;
    scheduleRender();
  }, { passive: true });
  hero.addEventListener('pointerleave', resetPointer);
  window.addEventListener('blur', resetPointer);
  window.addEventListener('resize', resizeScene);
  window.addEventListener('pageshow', scheduleRender);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(resizeScene);
    observer.observe(art);
    observer.observe(copy);
    observer.observe(stage);
  }
  reduceMotion.addEventListener('change', () => {
    updateMotion();
    scheduleRender();
  });
})();
