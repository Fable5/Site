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

  const stage = hero.querySelector('.hero-visual');
  const labels = [...hero.querySelectorAll('.hero-words li')].map(item => item.textContent.toUpperCase());
  const canvas = stage.querySelector('.hero-scene');
  const guide = stage.querySelector('.hero-orbit-guide');
  const effects = stage.querySelector('.hero-scene-effects');
  const context = canvas.getContext('2d');
  const guideContext = guide.getContext('2d');
  const effectContext = effects.getContext('2d');
  if (!context || !guideContext || !effectContext) return;

  const fallback = stage.querySelector('.hero-mark-preview');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const fullTurn = Math.PI * 2;
  const focalLength = 3050;
  const playbackDuration = 2140;
  const pointer = { x: 0, y: 0 };
  const pointerTarget = { x: 0, y: 0 };
  let lastFrameTime = 0;
  let size = 0;
  let pixelRatio = 0;
  let lastTime;
  let orbitProgress;
  let animationFrame = 0;

  const accent = '223 105 41';
  const solids = [
    makeSolid(armOutline, {
      depth: 86, bevel: 7, spread: [-125, -124],
      silver: true,
      wall: [108, 112, 119], rim: [218, 222, 228],
    }),
    makeSolid(armOutline.map(([x, y]) => [-x, -y]), {
      depth: 86, bevel: 7, spread: [125, 124],
      silver: true,
      wall: [82, 86, 93], rim: [198, 202, 208],
    }),
    makeSolid(starOutline, {
      depth: 31, bevel: 3, spread: [0, 0],
      faceColors: ['#fff5ee', '#ff995e', `rgb(${accent})`],
      wall: [146, 63, 23], rim: [255, 160, 105],
    }),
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

  function phase(ms, start, end) {
    return ease(clampUnit((ms - start) / (end - start)));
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

  // Both arms share one studio reflection. Its position follows the camera angle.
  function silverFinish(view, star, spark) {
    const n = view(0, 0, 1);
    // Limit travel during the large opening turn so the light stays on the mark.
    const shift = .16 * Math.tanh(-3.6 * (n.x + .405) - 2.6 * (n.y + .12));
    const y = size * (.515 + shift);
    const band = context.createLinearGradient(.36 * size, y - .30 * size, .64 * size, y + .30 * size);
    band.addColorStop(0, '#969ba3');
    band.addColorStop(.15, '#fafbfc');
    band.addColorStop(.26, '#e0e3e7');
    band.addColorStop(.42, '#9399a1');
    band.addColorStop(.47, '#bbc0c6');
    band.addColorStop(.55, '#ffffff');
    band.addColorStop(.63, '#e3e5e8');
    band.addColorStop(.81, '#828892');
    band.addColorStop(.95, '#cdd1d6');
    band.addColorStop(1, '#f4f4f5');
    const warmth = context.createRadialGradient(star.x, star.y, 0, star.x, star.y, size * (.142 + spark * .06));
    warmth.addColorStop(0, `rgb(255 129 54 / ${.78 + .2 * spark})`);
    warmth.addColorStop(.42, `rgb(255 153 85 / ${.28 + .24 * spark})`);
    warmth.addColorStop(1, 'rgb(255 165 98 / 0)');
    return { band, warmth };
  }

  function drawSolid(model, glow, camera, reflection, finish) {
    const { solid, back, front, backEdge, frontEdge, normal } = model;
    const { project, facesCamera } = camera;
    const rear = back.map(project), rearShoulder = backEdge.map(project);
    const face = front.map(project), frontShoulder = frontEdge.map(project);

    const panels = [];
    function addPanel(viewPoints, screenPoints, direction, material, base) {
      if (!facesCamera(viewPoints[0], direction)) return;
      const light = Math.max(0, -.38 * direction.x - .59 * direction.y + .71 * direction.z);
      const shade = Math.round(light * 20) / 20;
      let brightness = base + .4 * shade;
      if (solid.silver) {
        const facing = (-.56 * direction.x - .49 * direction.y + .665 * direction.z)
          / Math.hypot(direction.x, direction.y, direction.z);
        const specular = Math.pow(Math.max(0, facing), 14);
        brightness = Math.round((.49 + .65 * shade + .85 * specular) * 32) / 32;
      }
      panels.push({
        points: screenPoints,
        z: viewPoints.reduce((sum, point) => sum + point.z, 0) / viewPoints.length,
        fill: rgb(material, brightness),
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

    let gradient = solid.silver ? finish.band : null;
    if (!solid.silver) {
      const xs = surface.map((point) => point.x), ys = surface.map((point) => point.y);
      gradient = context.createLinearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
      gradient.addColorStop(0, solid.faceColors[0]);
      gradient.addColorStop(.47, solid.faceColors[1]);
      gradient.addColorStop(1, solid.faceColors[2]);
    }
    trace(surface);
    context.fillStyle = gradient;
    context.fill();
    if (solid.silver) {
      context.fillStyle = finish.warmth;
      context.fill();
    }
    if (glow > 0) {
      context.fillStyle = `rgb(255 255 255 / ${.43 * glow})`;
      context.fill();
    } else if (reflection) {
      // Both arms reflect the same strip light across the join.
      context.fillStyle = reflection;
      context.fill();
    }
    context.lineWidth = size * .0014;
    context.strokeStyle = '#ffffff5c';
    context.stroke();
  }

  function stripLight(ms) {
    if (ms < 620 || ms >= 1680) return null;
    const x = size * (-.22 + 1.44 * phase(ms, 620, 1680));
    const light = context.createLinearGradient(x - .23 * size, .40 * size, x + .23 * size, .60 * size);
    light.addColorStop(0, 'transparent');
    light.addColorStop(.24, '#44210c30');
    light.addColorStop(.43, '#ffdcc680');
    light.addColorStop(.49, '#ffffffdf');
    light.addColorStop(.58, '#fffaf475');
    light.addColorStop(1, 'transparent');
    return light;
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

  // Lay out the service names on a fixed arc so they stay readable as the mark turns.
  function drawOrbit(reveal) {
    guideContext.clearRect(0, 0, size, size);
    if (!reveal) return;
    const radius = size * .45;
    const fontSize = Math.min(size * .038, Math.max(12, size * .026));
    const gap = Math.PI / 18;
    const arc = Math.PI * .83;
    const spacing = (arc - gap * (labels.length - 1)) / labels.join('').length;
    guideContext.save();
    guideContext.translate(size / 2, size / 2);
    const sweep = reveal * Math.PI;
    const bottom = Math.PI / 2;
    if (reveal < 1) {
      guideContext.beginPath();
      guideContext.moveTo(0, 0);
      guideContext.arc(0, 0, size, bottom - sweep, bottom + sweep);
      guideContext.clip();
    }
    guideContext.textAlign = 'center';
    guideContext.textBaseline = 'middle';
    guideContext.font = `600 ${fontSize}px "Inter Tight", "Segoe UI", sans-serif`;
    guideContext.fillStyle = `rgb(${accent})`;

    let angle = -arc / 2;
    labels.forEach((label, index) => {
      for (const letter of label) {
        guideContext.save();
        guideContext.rotate(angle + spacing / 2);
        guideContext.fillText(letter, 0, -radius);
        guideContext.restore();
        angle += spacing;
      }
      if (index < labels.length - 1) {
        guideContext.beginPath();
        guideContext.arc(Math.sin(angle + gap / 2) * radius, -Math.cos(angle + gap / 2) * radius,
          fontSize * .12, 0, fullTurn);
        guideContext.fill();
        angle += gap;
      }
    });

    const inset = (Math.PI - arc) / 2 - gap / 2;
    guideContext.lineWidth = 1;
    guideContext.strokeStyle = `rgb(${accent} / 55%)`;
    guideContext.beginPath();
    guideContext.arc(0, 0, radius, -inset, Math.PI + inset);
    guideContext.stroke();

    guideContext.strokeStyle = '#ffffff38';
    guideContext.beginPath();
    guideContext.arc(0, 0, size * .407, 0, fullTurn);
    guideContext.stroke();
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0;
      guideContext.rotate(fullTurn / 60);
      guideContext.fillStyle = major ? '#ffffff85' : '#ffffff45';
      guideContext.fillRect(-.5, size * .407, 1, size * (major ? .016 : .006));
    }
    guideContext.restore();
    if (reveal < 1) {
      drawTracer(bottom + sweep, 1, reveal);
      drawTracer(bottom - sweep, -1, reveal);
    }
  }

  function drawTracer(head, direction, reveal) {
    const radius = size * .407;
    const tail = head - direction * Math.min(.85, Math.PI * reveal);
    const x = radius * Math.cos(head), y = radius * Math.sin(head);
    guideContext.save();
    guideContext.translate(size / 2, size / 2);
    guideContext.globalAlpha = Math.min(1, reveal * 12, (1 - reveal) * 9);
    const trail = guideContext.createLinearGradient(radius * Math.cos(tail), radius * Math.sin(tail), x, y);
    trail.addColorStop(0, 'transparent');
    trail.addColorStop(.8, '#df6929');
    trail.addColorStop(1, '#fff3df');
    guideContext.beginPath();
    guideContext.arc(0, 0, radius, tail, head, direction < 0);
    guideContext.lineWidth = Math.max(1, size * .0024);
    guideContext.strokeStyle = trail;
    guideContext.stroke();
    const r = size * .039;
    const tip = guideContext.createRadialGradient(x, y, 0, x, y, r);
    tip.addColorStop(0, '#fffbe6');
    tip.addColorStop(.1, '#ffa268');
    tip.addColorStop(.32, '#df69296e');
    tip.addColorStop(1, 'transparent');
    guideContext.fillStyle = tip;
    guideContext.fillRect(x - r, y - r, 2 * r, 2 * r);
    guideContext.restore();
  }

  function drawGlow(view, project, strength) {
    const position = project(view(0, 0, 14));
    const radius = size * (.105 + .17 * strength);
    const glow = effectContext.createRadialGradient(position.x, position.y, 0, position.x, position.y, radius);
    glow.addColorStop(0, `rgb(${accent} / ${.18 + .4 * strength})`);
    glow.addColorStop(.4, `rgb(${accent} / ${.045 + .23 * strength})`);
    glow.addColorStop(1, 'transparent');
    effectContext.fillStyle = glow;
    effectContext.fillRect(position.x - radius, position.y - radius, 2 * radius, 2 * radius);
  }

  // The arms lock around the star before the camera swings past the front face.
  function poseAt(ms, approach) {
    const open = 1 - phase(ms, 90, 680);
    const swing = phase(ms, 40, 1050);
    const settle = phase(ms, 1050, playbackDuration);
    const pitch = -.34 + .58 * swing - .12 * settle;
    const yaw = -1.05 + 1.74 * swing - 1.11 * settle;
    const distance = 3090 + 2380 * open + 460 * phase(ms, 660, 1140) - 180 * settle;
    const camera = moveCamera(tilt(pitch, yaw), distance,
      pointer.x * distance * .13, pointer.y * distance * .09);
    return {
      view: camera.view,
      starView: approach ? tilt(pitch + (.08 - pitch) * approach, yaw - (.34 + yaw) * approach) : camera.view,
      angle: -1.08 + 1.24 * phase(ms, 0, 885) - .21 * phase(ms, 885, 1890),
      spread: 2.25 * open,
      lift: 185 * open,
      camera: perspective(camera.distance, 0, .015 * swing),
    };
  }

  function drawEffects(bodies, view, project, glow, armOpacity) {
    effectContext.clearRect(0, 0, size, size);
    drawGlow(view, project, glow);
    if (!armOpacity) return;
    effectContext.save();
    effectContext.globalAlpha = armOpacity;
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

  function draw(ms) {
    context.clearRect(0, 0, size, size);
    const approach = 1 - phase(ms, 15, 620);
    const { view, starView, angle, spread, lift, camera } = poseAt(ms, approach);
    const armOpacity = phase(ms, 45, 370);
    const spark = phase(ms, 550, 688) - phase(ms, 688, 1120);
    const glow = .18 + .44 * approach + .82 * spark;
    const reflection = armOpacity && stripLight(ms);
    const finish = armOpacity && silverFinish(view, camera.project(starView(0, 0, 19 * glow)), spark);
    const bodies = [];
    if (armOpacity) {
      bodies.push(
        { model: projectSolid(solids[0], view, angle, spread, lift, 1), glow: 0 },
        { model: projectSolid(solids[1], view, angle, spread, -lift, 1), glow: 0 },
      );
    }
    bodies.push({ model: projectSolid(solids[2], starView, angle - .58 * approach, 0, 19 * glow,
      1 + 3.75 * approach + .32 * spark), glow });

    drawEffects(bodies, starView, camera.project, glow, armOpacity);
    context.save();
    for (const body of bodies.sort((a, b) => a.model.z - b.model.z)) {
      context.globalAlpha = body.glow ? 1 : armOpacity;
      drawSolid(body.model, body.glow, camera, reflection, finish);
    }
    context.restore();
  }

  function fitCanvas(target, drawingContext, ratio) {
    const resolution = Math.max(1, Math.round(size * ratio));
    target.width = target.height = resolution;
    const scale = resolution / size;
    drawingContext.setTransform(scale, 0, 0, scale, 0, 0);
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
      fitCanvas(guide, guideContext, pixelRatio * 1.5);
      fitCanvas(effects, effectContext, .35);
    }

    const reduced = reduceMotion.matches;
    // Keep the opening pose and the CSS entrance on one clock during slow startup frames.
    const delta = Math.max(0, now - previousTick);
    previousTick = now;
    if (introAnimations.length && elapsed < 720 && delta < 2000) {
      elapsed += Math.min(delta, 50);
    } else {
      elapsed += delta;
    }
    elapsed = reduced ? playbackDuration : Math.min(playbackDuration, elapsed);
    if (introAnimations.length) {
      for (const animation of introAnimations) {
        if (animation.playState === 'idle') continue;
        animation.currentTime = elapsed;
        if (elapsed >= 720) animation.play();
      }
      if (elapsed >= 720) introAnimations = [];
    }
    const reveal = phase(elapsed, 720, 1850);
    if (resized || reveal !== orbitProgress) {
      orbitProgress = reveal;
      drawOrbit(reveal);
    }
    const pointerChanged = followPointer(now, reduced);
    const pointerInMotion = pointer.x !== pointerTarget.x || pointer.y !== pointerTarget.y;

    if (resized || elapsed !== lastTime || pointerChanged) {
      draw(elapsed);
    }
    if (elapsed !== lastTime) {
      lastTime = elapsed;
      hero.dispatchEvent(new CustomEvent('hero-orbit', { detail: elapsed / playbackDuration }));
    }
    if (!reduced && (elapsed < playbackDuration || pointerInMotion)) scheduleRender();
    const finished = !reduced && elapsed === playbackDuration;
    stage.classList.toggle('is-floating', finished);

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

  function resetPointer() {
    if (pointerTarget.x === 0 && pointerTarget.y === 0) return;
    pointerTarget.x = pointerTarget.y = 0;
    scheduleRender();
  }

  let previousTick = performance.now();
  let elapsed = 0;
  let introAnimations = [];
  hero.classList.add('has-hero-animation');
  render();
  if (!reduceMotion.matches && hero.getAnimations) {
    introAnimations = hero.getAnimations({ subtree: true })
      .filter(animation => animation.animationName?.startsWith('hero-'));
    for (const animation of introAnimations) animation.pause();
  }
  // The static orbit also needs the loaded font when motion is reduced.
  document.fonts.ready.then(() => {
    orbitProgress = -1;
    scheduleRender();
  });

  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reduceMotion.matches) return;
    const bounds = hero.getBoundingClientRect();
    pointerTarget.x = 2 * clampUnit((event.clientX - bounds.left) / bounds.width) - 1;
    pointerTarget.y = 2 * clampUnit((event.clientY - bounds.top) / bounds.height) - 1;
    scheduleRender();
  }, { passive: true });
  hero.addEventListener('pointerleave', resetPointer);
  window.addEventListener('blur', resetPointer);
  window.addEventListener('resize', scheduleRender);
  window.addEventListener('pageshow', scheduleRender);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(scheduleRender);
    observer.observe(stage);
  }
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) resetPointer();
    scheduleRender();
  });
})();
