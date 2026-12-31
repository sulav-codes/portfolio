// Splash cursor: colour stirred by the pointer, as a small fluid simulation on the GPU.
// Each frame moves the smoke along a velocity field, adds swirl, then removes
// divergence so the flow behaves like a liquid instead of spreading out.

const SETTINGS = {
  colors: "site" as "site" | "rainbow", // the site's primary colour, or every colour
  flowSize: 128, // grid cells along the short side for movement
  smokeSize: 960, // and for the visible colour
  follow: 30, // how closely the splash keeps up with the pointer
  force: 3400, // how hard the pointer pushes
  radius: 0.045, // width of the splash, relative to screen height
  strength: 0.12, // how much colour each frame of movement adds
  swirl: 3, // higher curls more tightly
  smokeFade: 3.5, // higher clears faster
  flowFade: 2,
  pressureSteps: 20,
  restAfter: 4, // seconds without movement before the simulation sleeps
};

type Point = [number, number];
type Target = {
  texture: WebGLTexture;
  buffer: WebGLFramebuffer;
  width: number;
  height: number;
};
type Program = {
  program: WebGLProgram;
  uniforms: Record<
    string,
    { type: number; location: WebGLUniformLocation | null }
  >;
};
type Values = Record<string, Target | number | number[]>;

const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 result;
uniform vec2 cell;
`;

// The four neighbouring cells, used by most passes.
const NEIGHBOURS = `
#define LEFT(t) texture(t, uv - vec2(cell.x, 0.0))
#define RIGHT(t) texture(t, uv + vec2(cell.x, 0.0))
#define DOWN(t) texture(t, uv - vec2(0.0, cell.y))
#define UP(t) texture(t, uv + vec2(0.0, cell.y))
`;

const SHADERS = {
  // Adds value along the line the pointer travelled, so fast moves leave no gaps.
  stroke: `
    uniform sampler2D source;
    uniform vec2 from, to;
    uniform vec3 value;
    uniform float aspect, radius;
    void main() {
      vec2 scale = vec2(aspect, 1.0);
      vec2 p = (uv - from) * scale, line = (to - from) * scale;
      float along = clamp(dot(p, line) / max(dot(line, line), 1e-8), 0.0, 1.0);
      vec2 away = p - line * along;
      result = texture(source, uv) + vec4(value * exp(-dot(away, away) / (radius * radius)), 0.0);
    }`,
  advect: `
    uniform sampler2D source, flow;
    uniform float dt, fade;
    void main() {
      result = texture(source, uv - dt * texture(flow, uv).xy * cell) / (1.0 + fade * dt);
    }`,
  curl: `${NEIGHBOURS}
    uniform sampler2D flow;
    void main() {
      float spin = RIGHT(flow).y - LEFT(flow).y - UP(flow).x + DOWN(flow).x;
      result = vec4(0.5 * spin, 0.0, 0.0, 1.0);
    }`,
  swirl: `${NEIGHBOURS}
    uniform sampler2D flow, curl;
    uniform float strength, dt;
    void main() {
      vec2 slope = 0.5 * vec2(abs(UP(curl).x) - abs(DOWN(curl).x), abs(LEFT(curl).x) - abs(RIGHT(curl).x));
      vec2 push = slope / (length(slope) + 1e-4) * strength * texture(curl, uv).x;
      result = vec4(clamp(texture(flow, uv).xy + push * dt, -1000.0, 1000.0), 0.0, 1.0);
    }`,
  divergence: `${NEIGHBOURS}
    uniform sampler2D flow;
    void main() {
      vec2 here = texture(flow, uv).xy;
      // The flow bounces off the edges of the screen.
      float l = uv.x < cell.x ? -here.x : LEFT(flow).x;
      float r = uv.x > 1.0 - cell.x ? -here.x : RIGHT(flow).x;
      float d = uv.y < cell.y ? -here.y : DOWN(flow).y;
      float u = uv.y > 1.0 - cell.y ? -here.y : UP(flow).y;
      result = vec4(0.5 * (r - l + u - d), 0.0, 0.0, 1.0);
    }`,
  pressure: `${NEIGHBOURS}
    uniform sampler2D pressure, divergence;
    void main() {
      float around = LEFT(pressure).x + RIGHT(pressure).x + DOWN(pressure).x + UP(pressure).x;
      result = vec4(0.25 * (around - texture(divergence, uv).x), 0.0, 0.0, 1.0);
    }`,
  project: `${NEIGHBOURS}
    uniform sampler2D flow, pressure;
    void main() {
      vec2 slope = vec2(RIGHT(pressure).x - LEFT(pressure).x, UP(pressure).x - DOWN(pressure).x);
      result = vec4(texture(flow, uv).xy - slope, 0.0, 1.0);
    }`,
  // Shades the slopes of the colour, which gives the splash its rolled edges.
  show: `${NEIGHBOURS}
    uniform sampler2D smoke;
    uniform float opacity;
    void main() {
      vec3 color = max(texture(smoke, uv).rgb, 0.0);
      vec2 slope = vec2(length(RIGHT(smoke).rgb) - length(LEFT(smoke).rgb), length(UP(smoke).rgb) - length(DOWN(smoke).rgb));
      float light = clamp(normalize(vec3(slope, length(cell))).z + 0.7, 0.7, 1.0);
      float amount = max(color.r, max(color.g, color.b));
      float alpha = min(amount, 1.0) * opacity;
      // A grain too fine to see hides the bands in faint gradients.
      float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      alpha = clamp(alpha + (noise - 0.5) / 255.0 * step(0.002, alpha), 0.0, 1.0);
      result = vec4(color / max(amount, 1e-4) * light * alpha, alpha);
    }`,
};

type Shader = keyof typeof SHADERS;

function createProgram(gl: WebGL2RenderingContext, source: string): Program {
  const program = gl.createProgram();
  for (const [type, code] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, HEAD + source],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || "Shader failed to link");
  }
  const uniforms: Program["uniforms"] = {};
  for (
    let i = 0;
    i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    i++
  ) {
    const { name, type } = gl.getActiveUniform(program, i)!;
    uniforms[name] = { type, location: gl.getUniformLocation(program, name) };
  }
  return { program, uniforms };
}

function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
): Target {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [key, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ]) {
    gl.texParameteri(gl.TEXTURE_2D, key, value);
  }
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA16F,
    width,
    height,
    0,
    gl.RGBA,
    gl.HALF_FLOAT,
    null,
  );
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    texture,
    0,
  );
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return { texture, buffer, width, height };
}

/** The colour of the host element, which the stylesheet sets for each theme. */
function siteColor(host: HTMLElement) {
  const channels = getComputedStyle(host).color.match(/[\d.]+/g) ?? [];
  return channels.slice(0, 3).map((channel) => Number(channel) / 255);
}

/** A bright colour from a position on the colour wheel, where 1 is a full turn. */
function rainbow(hue: number) {
  return [5, 3, 1].map((offset) => {
    const k = (offset + hue * 6) % 6;
    return 1 - Math.max(0, Math.min(k, 4 - k, 1));
  });
}

/** Starts the smoke inside `host` and returns a function that removes it. */
export function startFluid(host: HTMLElement): () => void {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    depth: false,
    antialias: false,
    // Without a real GPU this would slow the whole page down, so do without it.
    failIfMajorPerformanceCaveat: true,
  });
  const supported =
    context?.getExtension("EXT_color_buffer_float") ||
    context?.getExtension("EXT_color_buffer_half_float");
  if (!context || !supported) return () => {};
  const gl: WebGL2RenderingContext = context;

  const programs = {} as Record<Shader, Program>;
  for (const name of Object.keys(SHADERS) as Shader[])
    programs[name] = createProgram(gl, SHADERS[name]);
  gl.bindVertexArray(gl.createVertexArray());
  host.append(canvas);

  let targets = createTargets();
  let frame = 0;
  let lastTime = 0;
  let lastMove = 0;
  let pointer: Point | null = null; // where the pointer is
  let trail: Point | null = null; // the end of the splash, just behind it
  let click: Point | null = null; // a click waiting to burst
  let activeTouchId: number | null = null;
  let hue = Math.random();

  function draw(name: Shader, target: Target | null, values: Values) {
    const { program, uniforms } = programs[name];
    gl.useProgram(program);
    let unit = 0;
    for (const key in values) {
      const uniform = uniforms[key];
      if (!uniform) continue;
      const value = values[key];
      if (typeof value === "number") gl.uniform1f(uniform.location, value);
      else if (!Array.isArray(value)) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value.texture);
        gl.uniform1i(uniform.location, unit++);
      } else if (uniform.type === gl.FLOAT_VEC2)
        gl.uniform2fv(uniform.location, value);
      else gl.uniform3fv(uniform.location, value);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer ?? null);
    gl.viewport(
      0,
      0,
      target?.width ?? canvas.width,
      target?.height ?? canvas.height,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // A pass cannot read the texture it writes, so these come in swapping pairs.
  function update(
    name: Shader,
    key: "flow" | "pressure" | "smoke",
    values: Values,
  ) {
    const pair = targets[key];
    draw(name, pair[1], values);
    pair.reverse();
  }

  function createTargets() {
    const { innerWidth: width, innerHeight: height } = window;
    // The smoke is soft, so the canvas never needs more than one pixel per CSS pixel.
    canvas.width = width;
    canvas.height = height;
    const make = (size: number) => {
      const scale = size / Math.min(width, height);
      return createTarget(
        gl,
        Math.round(width * scale),
        Math.round(height * scale),
      );
    };
    const { flowSize, smokeSize } = SETTINGS;
    return {
      flow: [make(flowSize), make(flowSize)],
      pressure: [make(flowSize), make(flowSize)],
      smoke: [make(smokeSize), make(smokeSize)],
      curl: [make(flowSize)],
      divergence: [make(flowSize)],
    };
  }

  function resize() {
    for (const { texture, buffer } of Object.values(targets).flat()) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(buffer);
    }
    targets = createTargets();
  }

  /** Pushes the fluid from one point towards another and colours it. */
  function splash(from: Point, to: Point, amount: number, colorHue: number) {
    const { flow, smoke } = targets;
    const aspect = canvas.width / canvas.height;
    const path = { from, to, aspect, radius: SETTINGS.radius };
    const { force } = SETTINGS;
    const push = [
      (to[0] - from[0]) * aspect * force,
      (to[1] - from[1]) * force,
      0,
    ];
    const color =
      SETTINGS.colors === "site" ? siteColor(host) : rainbow(colorHue);
    update("stroke", "flow", { ...path, source: flow[0], value: push });
    update("stroke", "smoke", {
      ...path,
      source: smoke[0],
      value: color.map((c) => c * amount),
    });
  }

  function step(dt: number) {
    const { flow, smoke, curl, divergence, pressure } = targets;
    const cell = [1 / flow[0].width, 1 / flow[0].height];
    const aspect = canvas.width / canvas.height;

    if (pointer && trail) {
      const ease = 1 - Math.exp(-SETTINGS.follow * dt);
      const from = trail;
      trail = [
        from[0] + (pointer[0] - from[0]) * ease,
        from[1] + (pointer[1] - from[1]) * ease,
      ];
      const distance = Math.hypot(
        (trail[0] - from[0]) * aspect,
        trail[1] - from[1],
      );
      hue = (hue + distance * 0.35) % 1;
      const amount = SETTINGS.strength * (1 - Math.exp(-distance * 200));
      splash(from, trail, amount, hue);
    }

    if (click) {
      // One bright drop, given a slight nudge in a random direction.
      const nudge = () => (Math.random() - 0.5) * 0.004;
      splash(
        click,
        [click[0] + nudge(), click[1] + nudge()],
        SETTINGS.strength * 8,
        hue,
      );
      click = null;
    }

    draw("curl", curl[0], { cell, flow: flow[0] });
    update("swirl", "flow", {
      cell,
      flow: flow[0],
      curl: curl[0],
      strength: SETTINGS.swirl,
      dt,
    });
    draw("divergence", divergence[0], { cell, flow: flow[0] });
    for (let i = 0; i < SETTINGS.pressureSteps; i++) {
      update("pressure", "pressure", {
        cell,
        pressure: pressure[0],
        divergence: divergence[0],
      });
    }
    update("project", "flow", { cell, flow: flow[0], pressure: pressure[0] });
    update("advect", "flow", {
      cell,
      source: flow[0],
      flow: flow[0],
      dt,
      fade: SETTINGS.flowFade,
    });
    update("advect", "smoke", {
      cell,
      source: smoke[0],
      flow: flow[0],
      dt,
      fade: SETTINGS.smokeFade,
    });
  }

  function tick(time: number) {
    const dt = Math.min((time - lastTime) / 1000, 1 / 30);
    lastTime = time;
    step(dt);
    const resting = time - lastMove > SETTINGS.restAfter * 1000;
    const dark = document.documentElement.classList.contains("dark");
    draw("show", null, {
      cell: [1 / canvas.width, 1 / canvas.height],
      smoke: targets.smoke[0],
      opacity: resting ? 0 : dark ? 1 : 0.7,
    });
    frame = resting ? 0 : requestAnimationFrame(tick);
  }

  const position = ({
    clientX,
    clientY,
  }: {
    clientX: number;
    clientY: number;
  }): Point => [clientX / innerWidth, 1 - clientY / innerHeight];

  function wake() {
    lastMove = performance.now();
    if (frame) return;
    lastTime = lastMove;
    frame = requestAnimationFrame(tick);
  }

  function onDown(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    pointer = trail = click = position(event);
    wake();
  }

  function onMove(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    pointer = position(event);
    trail ??= pointer;
    wake();
  }

  function onTouchStart(event: TouchEvent) {
    if (activeTouchId !== null) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    activeTouchId = touch.identifier;
    pointer = trail = click = position(touch);
    wake();
  }

  function onTouchMove(event: TouchEvent) {
    if (activeTouchId === null) return;
    const touch = Array.from(event.changedTouches).find(
      (item) => item.identifier === activeTouchId,
    );
    if (!touch) return;
    pointer = position(touch);
    trail ??= pointer;
    wake();
  }

  function onTouchEnd(event: TouchEvent) {
    if (
      activeTouchId === null ||
      !Array.from(event.changedTouches).some(
        (touch) => touch.identifier === activeTouchId,
      )
    ) {
      return;
    }
    activeTouchId = null;
    pointer = trail = null;
  }

  function onLeave() {
    pointer = trail = null;
  }

  function onLost() {
    cancelAnimationFrame(frame);
    listeners.abort();
    canvas.remove();
  }

  const listeners = new AbortController();
  const options = { passive: true, signal: listeners.signal };
  resize();
  window.addEventListener("resize", resize, options);
  window.addEventListener("pointerdown", onDown, options);
  window.addEventListener("pointermove", onMove, options);
  window.addEventListener("touchstart", onTouchStart, options);
  window.addEventListener("touchmove", onTouchMove, options);
  window.addEventListener("touchend", onTouchEnd, options);
  window.addEventListener("touchcancel", onTouchEnd, options);
  document.documentElement.addEventListener("pointerleave", onLeave, options);
  canvas.addEventListener("webglcontextlost", onLost, options);

  return () => {
    onLost();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}
