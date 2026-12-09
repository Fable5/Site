function initPriceBlackHole(hole, reduceMotion, formationDuration) {
  const canvas = hole.querySelector('.price-black-hole-canvas');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  if (!gl) return null;

  const projectionSource = `
    const float focalLength = 0.55;
    const float cameraDistance = 10.5;

    mat2 rotate(float angle) {
      float s = sin(angle);
      float c = cos(angle);
      return mat2(c, s, -s, c);
    }
  `;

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
    uniform float formation;
    uniform float aspect;
    uniform vec2 view;
    ${projectionSource}

    vec4 accretion(vec3 hit) {
      float radius = length(hit.xz);
      if (radius <= 0.83 || radius >= 4.95) return vec4(0.0);

      float angle = atan(hit.z, hit.x);
      float orbit = angle - time * 1.28 / (radius * sqrt(radius));
      float ripple = sin(orbit * 3.0 - radius * 2.2) + 0.38 * sin(orbit * 7.0 + radius * 3.4);
      float streak = 0.5 + 0.5 * sin(radius * 30.0 + ripple * 2.8);
      float stream = 0.5 + 0.5 * sin(radius * 14.0 + ripple * 2.2 + sin(orbit * 5.0));
      float gap = 0.5 + 0.5 * sin(orbit * 4.0 + radius * 8.2 + ripple);
      float broken = smoothstep(-0.55, 0.7, sin(orbit * 3.0 - radius * 8.0 + ripple) +
        0.4 * sin(orbit * 11.0 + radius * 9.0));
      float inner = 1.0 - smoothstep(1.65, 2.75, radius + 0.19 * ripple);
      float edge = smoothstep(0.83, 1.02, radius) * (1.0 - smoothstep(4.15, 4.95, radius + 0.15 * ripple));
      float band = smoothstep(1.0, 4.95, radius);
      float reveal = smoothstep(mix(0.01, 0.14, band), mix(0.65, 0.96, band), formation);

      // Keep the outer disk blue on the left and warmer on the approaching side.
      float warm = smoothstep(-0.23, 0.83, (hit.x + 0.48 * hit.z) / radius);
      vec3 blue = mix(vec3(0.09, 0.16, 1.0), vec3(0.24, 0.87, 1.0), smoothstep(0.67, 0.98, stream));
      vec3 red = mix(vec3(1.0, 0.12, 0.19), vec3(1.0, 0.36, 0.32), stream);
      vec3 outer = mix(blue, red, warm);
      outer = mix(outer, vec3(0.34, 0.98, 0.86), smoothstep(0.93, 1.0, streak) * gap * 0.72);

      vec3 whiteGold = mix(vec3(0.84, 0.94, 1.0), vec3(1.0, 0.97, 0.67), smoothstep(-0.8, 0.85, hit.z));
      vec3 accent = mix(vec3(0.29, 0.99, 0.72), vec3(1.0, 0.27, 0.51), smoothstep(0.24, 0.81, gap));
      float flecks = smoothstep(0.73, 0.97, stream) * smoothstep(0.88, 1.82, radius) * 0.76;
      float filaments = 0.055 + 0.79 * smoothstep(0.64, 0.97, streak) * (0.2 + 0.8 * broken) +
        0.37 * smoothstep(0.50, 0.97, stream) * gap;
      float opacity = edge * reveal * mix(filaments, 0.89 + 0.11 * streak, inner);
      return vec4(mix(outer, mix(whiteGold, accent, flecks), inner), opacity);
    }

    void main() {
      vec2 screen = rotate(view.x) * (uv * vec2(1.0, aspect));
      float rise = formation / mix(0.57, 1.0, formation);
      float growth = smoothstep(0.0, 0.96, rise);
      vec2 p = screen / mix(0.22, 1.0, growth);

      // A broad wave follows the expanding disk and falls away as the edge settles.
      vec4 glow = vec4(0.0);
      if (formation > 0.015 && formation < 0.79) {
        vec2 pulsePosition = screen * vec2(1.0, 3.5);
        float distanceToPulse = (length(pulsePosition) - mix(0.11, 0.87, growth)) * 12.0;
        float pulse = exp(-distanceToPulse * distanceToPulse);
        float ignition = smoothstep(0.015, 0.25, formation) * (1.0 - smoothstep(0.34, 0.79, formation));
        float emission = ignition * (0.27 * pulse + 0.15 * exp(-dot(pulsePosition, pulsePosition) * 5.0));
        vec3 pulseColor = mix(vec3(0.34, 0.70, 1.0), vec3(1.0, 0.66, 0.44), smoothstep(-0.38, 0.46, screen.x));
        glow = vec4(pulseColor * emission, emission);
      }
      if (formation <= 0.0 || abs(p.y) > 0.55 || abs(p.x) > 1.2) {
        gl_FragColor = glow;
        return;
      }

      vec3 eyeAxis = vec3(0.0, sin(view.y), cos(view.y));
      vec3 up = vec3(0.0, eyeAxis.z, -eyeAxis.y);
      vec3 point = eyeAxis * cameraDistance;
      vec3 velocity = normalize(-eyeAxis + focalLength * (vec3(p.x, 0.0, 0.0) + up * p.y));
      vec3 angularMomentum = cross(point, velocity);
      float gravity = 0.5 * dot(angularMomentum, angularMomentum);
      vec4 light = vec4(0.0);
      float nearest = length(point);

      // Project distant streams directly and trace curved rays near the horizon.
      vec3 diskHit = point - velocity * (point.y / min(-0.001, velocity.y));
      float diskRadius = length(diskHit.xz);
      vec4 disk = accretion(diskHit);
      disk.a *= smoothstep(1.9, 2.75, diskRadius);

      float lensCoverage = 1.0 - smoothstep(0.34, 0.48, length(p));
      if (lensCoverage > 0.0) {
        for (int stepIndex = 0; stepIndex < 76; stepIndex++) {
          float r2 = dot(point, point);
          float r = sqrt(r2);
          float radialVelocity = dot(point, velocity);
          nearest = min(nearest, r);
          if (r < 0.34 || (r > cameraDistance && radialVelocity > 0.0) || light.a > 0.994) break;

          float stepSize = clamp(r * 0.15, 0.033, 0.8);
          velocity -= point * (gravity * stepSize / (r2 * r2 * r));
          vec3 next = point + velocity * stepSize;
          if ((point.y > 0.0) != (next.y > 0.0)) {
            vec3 crossing = mix(point, next, point.y / (point.y - next.y));
            vec4 layer = accretion(crossing);
            layer.a *= 1.0 - smoothstep(1.99, 2.85, length(crossing.xz));
            if (radialVelocity > 0.0) layer.a *= smoothstep(-0.05, 0.045, p.y);
            light += vec4(layer.rgb * layer.a, layer.a) * (1.0 - light.a);
          }
          point = next;
        }
      }
      light *= lensCoverage;

      float shadow = (1.0 - smoothstep(0.35, 0.40, nearest)) * smoothstep(-0.13, -0.055, p.y);
      disk.a *= 1.0 - shadow * (1.0 - step(0.0, diskHit.z));
      light += vec4(disk.rgb * disk.a, disk.a) * (1.0 - light.a);
      float rim = exp(-abs(nearest - 0.60) * 18.0) * 0.22 * smoothstep(-0.08, 0.06, p.y);
      float halo = exp(-dot(p * vec2(3.3, 4.9), p * vec2(3.3, 4.9))) * 0.19;
      float haze = exp(-p.y * p.y * 107.0 - p.x * p.x * 3.8) * 0.16;
      vec3 glowColor = mix(vec3(0.24, 0.40, 0.92), vec3(0.88, 0.25, 0.28), smoothstep(-0.36, 0.65, p.x));
      float remainingLight = (1.0 - light.a) * smoothstep(0.0, 0.88, formation);
      light += remainingLight * vec4(
        (vec3(1.0, 0.94, 0.67) * (rim + halo) + glowColor * haze) * (1.0 - shadow),
        (rim + halo + haze) * (1.0 - shadow) + shadow
      );
      // Soften the outer edge where the shader stops tracing.
      light *= 1.0 - smoothstep(0.43, 0.55, abs(p.y));
      gl_FragColor = light + glow * (1.0 - light.a);
    }
  `;

  const particleVertexSource = `
    attribute vec4 seed;
    uniform float time;
    uniform float formation;
    uniform vec2 view;
    uniform vec2 resolution;
    uniform float pixelRatio;
    varying vec4 particleLight;
    varying vec2 direction;
    varying vec3 shape;
    ${projectionSource}

    vec3 particlePosition(float seconds, float progress) {
      float angle = 6.283185 * seed.x + seconds * mix(0.82, 0.19, seed.y);
      float radius = mix(2.85, 5.35, seed.y);
      float height = (seed.z - 0.5) * mix(0.28, 2.75, step(0.70, abs(seed.w)));
      height += sin(angle * 2.0 + seed.y * 8.0) * 0.12;
      if (seed.w > 0.0) {
        float fall = smoothstep(seed.x * 0.18, 0.83 + seed.x * 0.14, progress);
        angle += fall * (1.35 + seed.z * 0.75);
        radius = mix(5.3 + seed.y * 1.3, 1.65 + seed.y, fall);
        height = (seed.z - 0.5) * 4.2 * (1.0 - fall);
      }
      return vec3(cos(angle) * radius, height, sin(angle) * radius);
    }

    vec2 project(vec3 world) {
      vec3 eyeAxis = vec3(0.0, sin(view.y), cos(view.y));
      vec3 up = vec3(0.0, eyeAxis.z, -eyeAxis.y);
      float depth = cameraDistance - dot(world, eyeAxis);
      return rotate(-view.x) * vec2(world.x, dot(world, up)) / (depth * focalLength);
    }

    void main() {
      float entering = step(0.0, seed.w);
      float introAlpha = smoothstep(seed.x * 0.17, 0.21 + seed.x * 0.17, formation) *
        (1.0 - smoothstep(0.49 + seed.x * 0.18, 0.96, formation));
      float dustAlpha = smoothstep(0.25, 0.72, formation) * (0.41 + 0.22 * sin(time * 2.0 + seed.x * 24.0));
      float alpha = mix(dustAlpha, introAlpha * 0.72, entering);
      vec2 head = project(particlePosition(time, formation));
      vec2 previous = project(particlePosition(time - 0.048, formation - 0.065));
      vec2 delta = (head - previous) * resolution.x * 0.5;
      float speed = length(delta);
      direction = delta / max(0.001, speed);
      float trail = min(speed * mix(0.72, 0.90, entering), mix(33.0, 24.0, entering) * pixelRatio);
      float radius = mix(0.82, 1.62, abs(seed.w)) * pixelRatio;
      float size = trail + radius * 5.0;
      vec2 center = (head * resolution.x - direction * trail) / resolution;
      gl_Position = vec4(center, 0.0, 1.0);
      gl_PointSize = size;
      shape = vec3(size, trail, radius);

      vec3 tint = mix(vec3(0.35, 0.72, 1.0), vec3(1.0, 0.51, 0.33), smoothstep(-0.25, 0.45, head.x));
      tint = mix(tint, vec3(0.98, 0.95, 0.79), smoothstep(0.78, 0.98, abs(seed.w)));
      particleLight = vec4(tint, alpha * smoothstep(0.12, 0.18, length(head)));
    }
  `;

  const particleFragmentSource = `
    precision highp float;
    varying vec4 particleLight;
    varying vec2 direction;
    varying vec3 shape;

    void main() {
      vec2 offset = (gl_PointCoord - 0.5) * vec2(shape.x, -shape.x);
      float halfTrail = shape.y * 0.5;
      float along = dot(offset, direction);
      float trailingPoint = clamp(along, -halfTrail, halfTrail);
      float distanceToTrail = length(offset - direction * trailingPoint) / shape.z;
      float distanceToHead = length(offset - direction * halfTrail) / shape.z;
      float trail = exp(-distanceToTrail * distanceToTrail * 2.6) * smoothstep(-halfTrail - 0.5, halfTrail + 0.5, along);
      float head = exp(-distanceToHead * distanceToHead * 1.4);
      float alpha = max(head, trail * 0.6) * particleLight.a;
      vec3 color = mix(particleLight.rgb, vec3(1.0, 0.98, 0.92), head * 0.57);
      gl_FragColor = vec4(color * alpha, alpha);
    }
  `;

  const upscaleFragmentSource = `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D scene;
    uniform vec2 sourceSize;
    uniform vec2 textureSize;

    void main() {
      vec2 texel = clamp((uv * 0.5 + 0.5) * sourceSize, vec2(0.5), sourceSize - 0.5);
      gl_FragColor = texture2D(scene, texel / textureSize);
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

  function linkProgram(vertexCode, fragmentCode, attribute) {
    const vertex = compile(gl.VERTEX_SHADER, vertexCode);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentCode);
    if (!vertex || !fragment) {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      return null;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, attribute);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    gl.deleteProgram(program);
    return null;
  }

  function getUniforms(program, names) {
    return Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
  }

  const program = linkProgram(vertexSource, fragmentSource, 'position');
  if (!program) return null;
  const diskUniforms = getUniforms(program, ['time', 'formation', 'view', 'aspect']);
  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const upscaleProgram = linkProgram(vertexSource, upscaleFragmentSource, 'position');
  const upscaleUniforms = upscaleProgram && getUniforms(upscaleProgram, ['sourceSize', 'textureSize']);
  const renderTexture = upscaleProgram && gl.createTexture();
  const renderTarget = renderTexture && gl.createFramebuffer();
  if (renderTarget) {
    gl.bindTexture(gl.TEXTURE_2D, renderTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, renderTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderTexture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  const dustCount = 82;
  const particleCount = 196;
  const particleProgram = linkProgram(particleVertexSource, particleFragmentSource, 'seed');
  const particleUniforms = particleProgram &&
    getUniforms(particleProgram, ['time', 'formation', 'view', 'resolution', 'pixelRatio']);
  const particleBuffer = particleProgram && gl.createBuffer();
  if (particleBuffer) {
    // A repeatable distribution keeps the resting scene consistent across visits.
    const seeds = new Float32Array(particleCount * 4);
    for (let i = 0; i < particleCount; i++) {
      seeds[i * 4] = (0.5 + i * 0.61803399) % 1;
      seeds[i * 4 + 1] = (0.5 + i * 0.75487767) % 1;
      seeds[i * 4 + 2] = (0.5 + i * 0.56984029) % 1;
      const size = 0.1 + ((0.5 + i * 0.43857902) % 1) * 0.9;
      seeds[i * 4 + 3] = i < dustCount ? -size : size;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  }

  gl.enableVertexAttribArray(0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let visible = false;
  let active = false;
  let frame = 0;
  let started = 0;
  let lastDraw = 0;
  let layoutWidth = 0;
  let canUpscale = false;
  const minRenderWidth = 640;

  function draw(now) {
    const elapsed = now - started;
    const progress = reduceMotion.matches ? 1 : Math.min(1, elapsed / formationDuration);
    const settle = progress ** 2 * (3 - 2 * progress);
    // Reach full detail before the motion finishes, keeping the onscreen canvas at one size.
    const detailProgress = Math.min(1, Math.max(0, (progress - 0.12) / (0.75 - 0.12)));
    const detailEase = detailProgress ** 2 * (3 - 2 * detailProgress);
    const detail = detailEase * (0.25 + 0.75 * detailEase);
    const width = canUpscale ? Math.round(minRenderWidth + (canvas.width - minRenderWidth) * detail) : canvas.width;
    const height = Math.round(canvas.height * width / canvas.width);
    const upscale = width < canvas.width;
    const opening = 1 - settle;
    const time = reduceMotion.matches ? 0 : elapsed / 1000 + 0.18 * settle;
    const roll = -0.045 + 0.06 * opening + 0.024 * Math.sin(time * 0.38);
    const tilt = 0.15 + 0.075 * opening + 0.023 * Math.sin(time * 0.48);

    gl.bindFramebuffer(gl.FRAMEBUFFER, upscale ? renderTarget : null);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(diskUniforms.time, time);
    gl.uniform1f(diskUniforms.formation, progress);
    gl.uniform2f(diskUniforms.view, roll, tilt);
    gl.uniform1f(diskUniforms.aspect, canvas.height / canvas.width);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (upscale) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(upscaleProgram);
      gl.uniform2f(upscaleUniforms.sourceSize, width, height);
      gl.uniform2f(upscaleUniforms.textureSize, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    if (particleBuffer) {
      gl.enable(gl.BLEND);
      gl.useProgram(particleProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.uniform1f(particleUniforms.time, time);
      gl.uniform1f(particleUniforms.formation, progress);
      gl.uniform2f(particleUniforms.view, roll, tilt);
      gl.uniform2f(particleUniforms.resolution, canvas.width, canvas.height);
      gl.uniform1f(particleUniforms.pixelRatio, canvas.width / layoutWidth);
      gl.drawArrays(gl.POINTS, 0, progress < 1 ? particleCount : dustCount);
    }
    lastDraw = now;
  }

  function tick(now) {
    const entering = now - started < formationDuration;
    if (now - lastDraw >= (entering ? 15 : 32)) draw(now);
    frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!active) return;

    layoutWidth = hole.clientWidth;
    const layoutHeight = hole.clientHeight;
    if (!layoutWidth || !layoutHeight) return;
    const scale = Math.min(window.devicePixelRatio || 1, 1.5, 1100 / layoutWidth);
    const width = Math.round(layoutWidth * scale);
    const height = Math.round(layoutHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      canUpscale = false;
      if (renderTarget && width > minRenderWidth) {
        gl.bindTexture(gl.TEXTURE_2D, renderTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, renderTarget);
        canUpscale = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    }
    draw(performance.now());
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
      started = performance.now();
      active = true;
      syncMotion();
      return true;
    },
    stop() {
      active = false;
      syncMotion();
    }
  };
}
