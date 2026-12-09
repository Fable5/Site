function animatePriceItems(list, layer, hole, duration) {
  const trailColors = ['#aacbff', '#ffb294', '#9edfff', '#ffc294'];
  const trailOpacities = [.40, .26, .15, .075];
  const trailInterval = 48;
  const tracks = [...list.children].map((item, index) => {
    const label = document.createElement('div');
    label.className = 'price-flight-label';
    label.textContent = item.textContent;
    const echoes = trailOpacities.map((_, echoIndex) => {
      const echo = label.cloneNode(true);
      echo.classList.add('price-flight-echo');
      echo.style.setProperty('--trail-color', trailColors[index]);
      echo.style.setProperty('--trail-blur', `${.6 + echoIndex * .52}px`);
      return echo;
    });
    layer.append(...echoes.slice().reverse(), label);
    item.style.opacity = 0;
    return { item, label, echoes, width: null, history: [] };
  });
  layer.hidden = false;

  const started = performance.now();
  let frame = 0;
  let running = true;

  function smooth(from, to, value) {
    const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  }

  function pathPoint(path, progress) {
    const t = Math.max(0, Math.min(1, progress));
    const travel = t * (.6 + .4 * t);
    // Pack the spiral turns closer together as the label falls toward the hole.
    const radius = (path.outerRadius ** 1.5 * (1 - travel) + path.innerRadius ** 1.5 * travel) ** (2 / 3);
    const angle = path.angle + .52 * Math.log(path.outerRadius / radius);
    return {
      x: path.center.x + Math.cos(angle) * radius,
      y: path.center.y + Math.sin(angle) * radius,
      radius
    };
  }

  function poseAt(path, progress, now) {
    const point = pathPoint(path, progress);
    const behind = pathPoint(path, progress - .008);
    const ahead = pathPoint(path, progress + .008);
    const angle = Math.atan2(ahead.y - behind.y, ahead.x - behind.x);
    const pull = 1 - smooth(path.horizon, path.horizon * 4.6, point.radius);
    const tension = smooth(.07, .34, progress) * (1 - smooth(.85, .99, progress));
    // Let the text stretch and recoil while its center keeps falling along the spiral.
    const flex = Math.sin((progress - .11) * Math.PI * 5.5) * tension;
    const strain = 1.03 * pull + .28 * tension + .24 * flex;
    const scale = .98 - .43 * (1 - smooth(path.innerRadius, path.horizon * 1.45, point.radius));
    return {
      time: now,
      x: point.x,
      y: point.y,
      angle,
      length: scale * (1 + strain),
      thickness: scale * (1 - .37 * strain),
      tilt: .27 * Math.sin(angle) * pull + .12 * flex,
      opacity: smooth(0, .11, progress) * smooth(path.horizon * .68, path.horizon * 1.42, point.radius)
    };
  }

  function previousPose(history, time) {
    if (time < history[0].time) return null;
    const index = history.findIndex(pose => pose.time >= time);
    if (index <= 0) return history.at(index);
    const after = history[index];
    const before = history[index - 1];
    const fraction = (time - before.time) / (after.time - before.time);
    const blend = key => before[key] + (after[key] - before[key]) * fraction;
    const turn = after.angle - before.angle;
    return {
      x: blend('x'),
      y: blend('y'),
      angle: before.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * fraction,
      length: blend('length'),
      thickness: blend('thickness'),
      tilt: blend('tilt'),
      opacity: blend('opacity')
    };
  }

  function place(element, pose, opacity = pose.opacity) {
    element.style.opacity = opacity;
    if (!opacity && element.style.transform) return;
    const { x, y, angle, length, thickness, tilt } = pose;
    element.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)
      rotate(${angle}rad) scale(${length}, ${thickness}) rotate(${tilt - angle}rad)`;
  }

  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(frame);
    layer.hidden = true;
    layer.replaceChildren();
    for (const { item } of tracks) item.style.removeProperty('opacity');
  }

  function draw(now) {
    const time = (now - started) / duration;
    if (time >= 1) {
      stop();
      return;
    }
    const { width, height } = layer.getBoundingClientRect();
    const well = hole.getBoundingClientRect();
    const center = { x: well.left + well.width / 2, y: well.top + well.height / 2 };
    const horizon = well.width * .077;
    // Keep the spiral centered on the disk as the section scrolls into view.
    const bounds = tracks.map(({ item }) => item.getBoundingClientRect());
    const sizes = tracks.map(({ item, width }, index) =>
      width === bounds[index].width ? null : getComputedStyle(item).fontSize);

    for (const [index, track] of tracks.entries()) {
      const rect = bounds[index];
      if (sizes[index]) {
        track.width = rect.width;
        for (const element of [track.label, ...track.echoes]) {
          element.style.width = `${rect.width}px`;
          element.style.fontSize = sizes[index];
        }
      }

      const clearanceX = rect.width / 2 + 14;
      const clearanceY = rect.height / 2 + 14;
      const start = [
        { x: width * .18, y: -clearanceY },
        { x: width + clearanceX, y: height * .32 },
        { x: width * .66, y: height + clearanceY },
        { x: -clearanceX, y: height * .68 }
      ][index];
      const dx = start.x - center.x;
      const dy = start.y - center.y;
      const outerRadius = Math.hypot(dx, dy);
      const path = {
        center,
        horizon,
        outerRadius,
        innerRadius: Math.min(horizon * .64, outerRadius),
        angle: Math.atan2(dy, dx)
      };

      const progress = (time - .025 - index * .055) / .69;
      const pose = poseAt(path, progress, now);
      track.item.style.opacity = smooth(.94, 1.12, progress);
      place(track.label, pose);

      const history = track.history;
      history.push(pose);
      const oldest = now - trailInterval * track.echoes.length;
      while (history.length > 2 && history[1].time < oldest) history.shift();
      for (const [echoIndex, echo] of track.echoes.entries()) {
        const past = previousPose(history, now - (echoIndex + 1) * trailInterval);
        if (past) place(echo, past, past.opacity * trailOpacities[echoIndex]);
      }
    }
    frame = requestAnimationFrame(draw);
  }

  draw(started);
  return stop;
}
