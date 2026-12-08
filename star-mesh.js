'use strict';

const drawNodstarStar = (() => {
  const outline = [
    [0, -1, 0], [.23, -.24, 0], [.81, 0, 0], [.23, .24, 0],
    [0, 1, 0], [-.23, .24, 0], [-.81, 0, 0], [-.23, -.24, 0],
  ];
  const vertices = [...outline, [0, 0, .34], [0, 0, -.26]];
  const faces = outline.flatMap((_, index) => {
    const next = (index + 1) % outline.length;
    return [[8, index, next], [9, next, index]];
  });

  return function drawStar(context, centerX, centerY, size, yaw, pitch, roll, color, opacity = 1) {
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
  };
})();
