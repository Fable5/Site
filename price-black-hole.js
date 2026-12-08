function initPriceBlackHole(hole, reduceMotion, formationDuration) {
  const canvas = hole.querySelector('.price-black-hole-canvas');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  if (!gl) return null;

  const vertexSource = `
    attribute vec2 position;
    varying vec2 uv;

    void main() {
      uv = position;
      gl_Position = vec4(position, 0.0, 1.0);
    }
  `;

  const fragmentSource = `
    precision highp float;
    varying vec2 uv;
    uniform float time;
    uniform float opening;
    uniform float formation;

    vec4 accretion(vec3 hit) {
      float r = length(hit.xz);
      if (r <= 1.33 || r >= 3.78) return vec4(0.0);

      float a = atan(hit.z, hit.x);
      // All filaments start together. The inner arcs brighten and wrap sooner.
      float band = (r - 1.33) / 2.45;
      float front = a - (0.9 + r * 2.6 - time * 0.72);
      float angle = abs(atan(sin(front), cos(front)));
      float sweep = 1.0 - pow(1.0 - formation, mix(4.5, 1.0, band));
      float arc = mix(0.18, 3.53, sweep);
      float ignition = pow(formation, mix(0.55, 3.1, band)) *
        (1.0 - smoothstep(arc - 0.28, arc, angle));
      float edge = smoothstep(1.33, 1.57, r) * (1.0 - smoothstep(3.24, 3.78, r));
      float phase = a - time * (1.05 / (r * sqrt(r)));
      float warp = sin(phase * 3.0 + r * 9.0) * 0.85 + sin(phase * 7.0 - r * 5.2) * 0.26;
      float fine = 0.5 + 0.5 * sin(r * 61.0 + warp * 1.4);
      float filament = 0.5 + 0.5 * sin(r * 24.0 + warp * 2.4);
      float knot = pow(0.5 + 0.5 * sin(phase * 4.0 - r * 11.0 + warp), 3.0);
      float heat = edge * (0.38 + 0.32 * filament + 0.10 * fine + 0.23 * knot);
      heat *= mix(1.0, 0.65, smoothstep(1.6, 3.6, r)) * (0.91 + 0.16 * sin(a + 0.7));
      vec3 orange = mix(vec3(0.94, 0.24, 0.05), vec3(1.0, 0.85, 0.48), smoothstep(0.22, 0.78, heat));
      return vec4(orange, clamp(heat, 0.0, 1.0) * ignition);
    }

    mat2 rotate(float angle) {
      float s = sin(angle);
      float c = cos(angle);
      return mat2(c, s, -s, c);
    }

    void main() {
      // The horizon and disk share one growing projection.
      float growth = formation * (1.0 + formation * (1.0 - formation));
      vec2 p = rotate(0.27 - 0.34 * opening) * uv / mix(0.035, 1.0, growth);
      if (formation <= 0.0 || dot(p, p) > 1.7) {
        gl_FragColor = vec4(0.0);
        return;
      }

      float tilt = 0.21 + opening * 0.28;
      vec3 eyeAxis = vec3(0.0, sin(tilt), cos(tilt));
      vec3 up = vec3(0.0, eyeAxis.z, -eyeAxis.y);
      vec3 point = eyeAxis * 8.9;
      vec3 velocity = normalize(-eyeAxis + 0.52 * (vec3(p.x, 0.0, 0.0) + up * p.y));
      vec3 angularMomentum = cross(point, velocity);
      float gravity = 0.78 * dot(angularMomentum, angularMomentum);
      vec4 light = vec4(0.0);
      float nearest = 10.0;

      // Trace a curved ray and collect light each time it crosses the disk.
      for (int stepIndex = 0; stepIndex < 52; stepIndex++) {
        float r2 = dot(point, point);
        float r = sqrt(r2);
        nearest = min(nearest, r);
        if (r < 0.54 || (r > 9.0 && dot(point, velocity) > 0.0) || light.a > 0.985) break;

        float stepSize = clamp(r * 0.16, 0.046, 0.57);
        velocity -= point * (gravity * stepSize / (r2 * r2 * r));
        vec3 next = point + velocity * stepSize;

        if (point.y * next.y < 0.0) {
          vec3 crossing = mix(point, next, point.y / (point.y - next.y));
          vec4 layer = accretion(crossing);
          light += vec4(layer.rgb * layer.a, layer.a) * (1.0 - light.a);
        }
        point = next;
      }

      float horizon = 1.0 - smoothstep(0.55, 0.68, nearest);
      float corona = exp(-dot(p * vec2(1.05, 2.25), p * vec2(1.05, 2.25)) * 3.0) * 0.18;
      corona *= smoothstep(0.0, 1.0, formation);
      float rim = exp(-abs(nearest - 0.85) * 12.0) * 0.27 * pow(formation, 0.7);
      float glow = (rim + corona) * (1.0 - horizon) * (1.0 - light.a);
      light += vec4(vec3(1.0, 0.26, 0.04) * glow, glow);
      light.a += horizon * (1.0 - light.a) * 0.97 * smoothstep(0.0, 0.11, formation);
      // The accumulated RGB already includes opacity, as the canvas compositor expects.
      gl_FragColor = light;
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  }

  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

  gl.useProgram(program);
  const position = gl.getAttribLocation(program, 'position');
  const time = gl.getUniformLocation(program, 'time');
  const opening = gl.getUniformLocation(program, 'opening');
  const formation = gl.getUniformLocation(program, 'formation');
  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  let visible = false;
  let active = false;
  let frame = 0;
  let started = null;
  let lastDraw = 0;

  function draw(now) {
    const elapsed = started === null ? 0 : now - started;
    const seconds = elapsed / 1000;
    const progress = Math.min(1, elapsed / formationDuration);
    const remaining = 1 - progress;
    gl.uniform1f(time, reduceMotion.matches ? 0 : seconds + 1.6 * (1 - remaining ** 3));
    gl.uniform1f(opening, reduceMotion.matches ? 0 : remaining ** 2);
    gl.uniform1f(formation, reduceMotion.matches ? 1 : progress);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    lastDraw = now;
  }

  function tick(now) {
    if (now - lastDraw >= 32) draw(now);
    frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!active) return;

    const size = Math.min(420, Math.round(hole.clientWidth));
    if (!size) return;
    if (canvas.width !== size) {
      canvas.width = canvas.height = size;
      gl.viewport(0, 0, size, size);
    }
    const now = performance.now();
    if (visible && started === null) started = now;
    draw(now);
    hole.dataset.rendered = 'true';

    if (visible && !reduceMotion.matches) frame = requestAnimationFrame(tick);
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(hole.parentElement);
  new ResizeObserver(syncMotion).observe(hole);
  reduceMotion.addEventListener('change', syncMotion);
  canvas.addEventListener('webglcontextlost', () => {
    active = false;
    delete hole.dataset.rendered;
    syncMotion();
  });

  return {
    start() {
      if (gl.isContextLost()) return;
      started = null;
      active = true;
      syncMotion();
    },
    stop() {
      active = false;
      syncMotion();
    }
  };
}
