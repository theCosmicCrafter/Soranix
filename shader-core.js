/* @soranix/shader-core browser runtime
   Headless WebGL2 fragment-shader renderer using Soranix's canonical audio uniform contract.
   The renderer owns compilation caching, spectrum upload, ping-pong feedback frames and the
   final ACES tone-map pass; it deliberately has no editor or application UI dependencies. */
(() => {
'use strict';

const VERTEX_SOURCE = `#version 300 es
in vec2 a_position;
out vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}`;

const UNIFORM_CONTRACT = `
uniform float u_time;
uniform float u_delta;
uniform vec2 u_resolution;
uniform float u_speed;
uniform float u_glow;
uniform float u_bass;
uniform float u_mid;
uniform float u_treble;
uniform float u_energy;
uniform float u_beat;
uniform float u_mood;
uniform sampler2D u_spectrum;
uniform sampler2D u_aiTex;
uniform sampler2D u_aiTexPrev;
uniform float u_aiTexMorph;
uniform float u_aiMix;
uniform sampler2D u_prevFrame;
`;

const AI_MORPH_HELPER = `
vec4 soranixAiTex(vec2 uv) {
  return mix(texture(u_aiTexPrev, uv), texture(u_aiTex, uv), clamp(u_aiTexMorph, 0.0, 1.0));
}
`;

const COPY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform sampler2D u_extTex;
uniform float u_extMix;
uniform float u_glow;
uniform float u_time;
uniform vec2 u_resolution;
uniform float u_bass;
uniform float u_mid;
uniform float u_treble;
uniform float u_beat;
uniform float u_mood;
out vec4 fragColor;
vec3 acesFilmic(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
vec3 sampleComposite(vec2 uv) {
  vec3 shaderColor = texture(u_tex, uv).rgb;
  vec3 externalColor = texture(u_extTex, uv).rgb;
  return mix(shaderColor, externalColor, clamp(u_extMix, 0.0, 1.0));
}
vec3 hueRotate(vec3 color, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(
    dot(color, vec3(0.299 + 0.701 * c + 0.168 * s, 0.587 - 0.587 * c + 0.330 * s, 0.114 - 0.114 * c - 0.497 * s)),
    dot(color, vec3(0.299 - 0.299 * c - 0.328 * s, 0.587 + 0.413 * c + 0.035 * s, 0.114 - 0.114 * c + 0.292 * s)),
    dot(color, vec3(0.299 - 0.299 * c + 1.250 * s, 0.587 - 0.588 * c - 1.050 * s, 0.114 + 0.886 * c - 0.203 * s))
  );
}
void main() {
  // Cosmic VFX post patterns translated to the compositor: wave displacement,
  // scanline band shear, chromatic split and slow hue rotation.
  vec2 uv = v_uv;
  vec2 centered = uv - 0.5;
  float radius = length(centered);
  uv += centered * radius * u_bass * 0.018;
  uv.x += sin(uv.y * 18.8496 + u_time * 3.0) * u_mid * 0.004;
  float band = step(0.82, fract(uv.y * 18.0 + u_time * 1.7));
  uv.x += band * sin(u_time * 5.0 + uv.y * 90.0) * u_beat * 0.0035;
  vec2 chroma = vec2(u_treble * (0.0015 + 0.0015 * sin(u_time * 3.0)), 0.0);
  vec3 color;
  color.r = sampleComposite(uv + chroma).r;
  color.g = sampleComposite(uv).g;
  color.b = sampleComposite(uv - chroma).b;
  color = hueRotate(color, u_mood * 0.22 + sin(u_time * 0.11) * 0.035);
  color *= max(0.0, u_glow);
  fragColor = vec4(acesFilmic(color), 1.0);
}`;

const BUILTIN_SHADERS = [
  {
    id: 'soranix-aurora-001',
    title: 'Soranix Aurora',
    author: 'theCosmicCrafter',
    tags: ['audio-reactive', 'aurora', 'procedural'],
    defaultSpeed: 1.0,
    defaultGlow: 0.82,
    supportsAiTex: true,
    audioProfile: 'broadband',
    source: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
${UNIFORM_CONTRACT}
float wave(vec2 p, float f, float speed) {
  return sin(p.x * f + u_time * speed + sin(p.y * (f * 0.63) + u_time * 0.7));
}
void main() {
  vec2 uv = v_uv;
  vec2 p = (uv - 0.5) * vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  float bassWarp = u_bass * 0.11 + u_beat * 0.035;
  p += normalize(p + vec2(0.0001)) * bassWarp * sin(length(p) * 9.0 - u_time * 2.2);
  vec2 refractUv = uv + vec2(wave(p, 4.0, 0.9), wave(p.yx, 3.2, -0.7)) * (0.012 + u_mid * 0.038);
  float w1 = wave(p + vec2(0.0, u_mood), 5.0, 1.2);
  float w2 = wave(p * 1.7 + vec2(4.2, 1.3), 7.0, -0.8);
  float w3 = wave(p * 0.7 - vec2(1.5, 3.0), 11.0, 0.45);
  float field = (w1 + w2 + w3) / 3.0 * 0.5 + 0.5;
  float spectrum = texture(u_spectrum, vec2(uv.x, 0.25)).r;
  vec3 ai = texture(u_aiTex, refractUv).rgb;
  vec3 palette = 0.52 + 0.48 * cos(6.28318 * (field + vec3(0.00, 0.33, 0.67) + u_mood * 0.23));
  vec3 procedural = palette * (0.22 + field * 0.85 + spectrum * (0.30 + u_treble * 0.45));
  procedural += vec3(0.10, 0.45, 0.95) * pow(max(0.0, 1.0 - abs(field - 0.52) * 5.0), 2.0) * (0.35 + u_mid);
  vec3 color = mix(procedural, ai * (0.35 + field), clamp(u_aiMix, 0.0, 1.0));
  vec3 echo = texture(u_prevFrame, mix(uv, refractUv, 0.22)).rgb * (0.72 + u_energy * 0.16);
  color = max(color, echo * (0.68 + u_beat * 0.18));
  fragColor = vec4(color, 1.0);
}`,
  },
  {
    id: 'soranix-neon-vortex-002',
    title: 'Neon Vortex',
    author: 'theCosmicCrafter',
    tags: ['psychedelic', 'tunnel', 'audio-reactive'],
    defaultSpeed: 1.0,
    defaultGlow: 0.9,
    supportsAiTex: true,
    audioProfile: 'percussive',
    source: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
${UNIFORM_CONTRACT}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  float r = length(p) + 0.0001;
  float a = atan(p.y, p.x);
  float tunnel = 0.18 / r + u_time * (0.55 + u_speed * 0.35);
  float bands = sin(a * 8.0 + tunnel * 2.5) * sin(tunnel * 5.0 - u_mood * 3.0);
  float rings = smoothstep(0.15, 0.95, sin(tunnel * 8.0 + bands + u_bass * 5.5) * 0.5 + 0.5);
  float spokes = pow(abs(sin(a * 12.0 + u_treble * 4.0 + tunnel)), 5.0);
  vec3 ai = texture(u_aiTex, vec2(a / 6.28318 + 0.5, fract(tunnel * 0.08))).rgb;
  vec3 neon = mix(vec3(0.03, 0.95, 0.62), vec3(0.92, 0.12, 1.0), sin(u_mood * 6.28318 + bands) * 0.5 + 0.5);
  vec3 color = neon * rings * (0.24 + u_energy * 0.75) + vec3(0.1, 0.45, 1.0) * spokes * (0.2 + u_treble);
  color += vec3(1.0, 0.18, 0.06) * u_beat * pow(max(0.0, 1.0 - r), 2.2);
  color = mix(color, ai * (rings + spokes + 0.15), clamp(u_aiMix, 0.0, 1.0));
  vec3 echo = texture(u_prevFrame, v_uv + normalize(v_uv - 0.5) * 0.006 * (1.0 + u_bass)).rgb * 0.82;
  fragColor = vec4(max(color, echo), 1.0);
}`,
  },
  {
    id: 'soranix-spectral-bloom-003',
    title: 'Spectral Bloom',
    author: 'theCosmicCrafter',
    tags: ['spectrum', 'bloom', 'waveform'],
    defaultSpeed: 1.0,
    defaultGlow: 0.76,
    supportsAiTex: false,
    audioProfile: 'spectral',
    source: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
${UNIFORM_CONTRACT}
void main() {
  vec2 uv = v_uv;
  float spec = texture(u_spectrum, vec2(uv.x, 0.25)).r;
  float wave = texture(u_spectrum, vec2(uv.x, 0.75)).r;
  float waveLine = exp(-abs(uv.y - (0.5 + (wave - 0.5) * 0.65)) * (28.0 - u_treble * 9.0));
  float bars = smoothstep(spec, spec + 0.025, uv.y) * smoothstep(0.98, 0.25, uv.y);
  vec2 centered = uv - 0.5;
  float radial = length(centered);
  float pulse = exp(-radial * (5.5 - u_bass * 2.2)) * (0.3 + u_beat * 1.5);
  vec3 barColor = mix(vec3(0.0, 0.85, 0.25), vec3(1.0, 0.12, 0.03), uv.y);
  vec3 color = barColor * bars * (0.24 + u_energy * 0.86);
  color += vec3(0.15, 0.8, 1.0) * waveLine * (0.45 + u_mid * 0.8);
  color += vec3(0.65, 0.18, 1.0) * pulse;
  vec3 echo = texture(u_prevFrame, uv + centered * 0.008).rgb * 0.76;
  fragColor = vec4(max(color, echo), 1.0);
}`,
  },
];

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

async function sourceKey(source) {
  if (crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) { h ^= source.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return 'fnv-' + (h >>> 0).toString(16);
}

function normalizeShaderSource(source) {
  let body = String(source || '').trim();
  body = body.replace(/\biTime\b/g, 'u_time')
    .replace(/\bftime\b/g, 'u_time')
    .replace(/\biResolution\b/g, 'u_resolution')
    .replace(/\biChannel0\b/g, 'u_aiTex')
    .replace(/\btexture2D\s*\(/g, 'texture(')
    .replace(/\btexture\s*\(\s*u_aiTex\s*,/g, 'soranixAiTex(')
    .replace(/\bgl_FragColor\b/g, 'fragColor');
  body = body.replace(/^#version[^\n]*\n?/, '').trim();
  body = body.replace(/^\s*precision\s+\w+\s+float\s*;\s*$/gm, '');
  body = body.replace(/^\s*in\s+vec2\s+v_uv\s*;\s*$/gm, '');
  body = body.replace(/^\s*out\s+vec4\s+fragColor\s*;\s*$/gm, '');
  body = body.replace(/^\s*uniform\s+(?:float|vec2|sampler2D)\s+u_(?:time|delta|resolution|speed|glow|bass|mid|treble|energy|beat|mood|spectrum|aiTex|aiTexPrev|aiTexMorph|aiMix|prevFrame)\s*;\s*$/gm, '');
  const usesMainImage = /\bmainImage\s*\(/.test(body);
  const hasMain = /\bvoid\s+main\s*\(/.test(body);
  if (usesMainImage && !hasMain) {
    body += `\nvoid main() {
  vec2 soranixFragCoord = v_uv * u_resolution;
  vec4 soranixFragColor = vec4(0.0);
  mainImage(soranixFragColor, soranixFragCoord);
  fragColor = soranixFragColor;
}`;
  }
  return `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
${UNIFORM_CONTRACT}
${AI_MORPH_HELPER}
${body.trim()}`;
}

class SoranixShaderCore {
  constructor(canvas, options = {}) {
    if (!canvas) throw new Error('SoranixShaderCore needs a canvas');
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false });
    if (!this.gl) throw new Error('WebGL 2 is unavailable');
    this.options = options;
    this.programs = new Map();
    this.shaderEntries = new Map();
    this.active = null;
    this.activeKey = '';
    this.startedAt = performance.now();
    this.lastAt = 0;
    this.frameNumber = 0;
    this.frameTimes = [];
    this.frameTimeCursor = 0;
    this.readTarget = null;
    this.writeTarget = null;
    this.targetKind = '';
    this.speed = options.speed ?? 1;
    this.glow = options.glow ?? 0.82;
    this.aiMix = options.aiMix ?? 0;
    this.aiTextures = null;
    this.aiTextureSize = null;
    this.aiPixels = null;
    this.aiMorphStartedAt = 0;
    this.aiPbos = null;
    this.aiPboIndex = 0;
    this.externalTexture = null;
    this.externalTextureSize = null;
    this.externalMix = 0;
    this.copyProgram = null;
    this.setShaderQueue = Promise.resolve();
    this.locations = new WeakMap();
    this.makeGeometry();
    this.makeStaticTextures();
    for (const shader of [...BUILTIN_SHADERS, ...(window.SORANIX_SHADER_PACK || [])]) this.addShader(shader);
  }

  makeGeometry() {
    const gl = this.gl;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  makeStaticTextures() {
    const gl = this.gl;
    this.spectrumTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.spectrumTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1024, 2, 0, gl.RED, gl.UNSIGNED_BYTE, null);
    this.spectrumPixels = new Uint8Array(2048);

    this.aiTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.aiTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const initialAiPixels = new Uint8Array([18, 8, 34, 255, 34, 12, 58, 255, 8, 28, 42, 255, 22, 10, 48, 255]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, initialAiPixels);
    this.aiTextureSize = '2x2';
    this.aiPixels = initialAiPixels;

    this.aiTexturePrev = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.aiTexturePrev);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, initialAiPixels);

    this.externalTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.externalTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(16));
    this.externalTextureSize = '2x2';
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  addShader(entry) {
    if (!entry?.id || !entry.source) throw new Error('shader entries need id and source');
    this.shaderEntries.set(entry.id, { defaultSpeed: 1, defaultGlow: 0.82, supportsAiTex: true, ...entry });
  }

  manifest() {
    return [...this.shaderEntries.values()].map(({ source, ...entry }) => ({ ...entry, compileStatus: 'registered' }));
  }

  async programFor(entry) {
    const normalized = normalizeShaderSource(entry.source);
    const key = await sourceKey(normalized);
    if (this.programs.has(key)) return { key, program: this.programs.get(key) };
    const gl = this.gl;
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
    const fs = compile(gl, gl.FRAGMENT_SHADER, normalized);
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'a_position');
    gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || 'unknown shader link error';
      gl.deleteProgram(program);
      throw new Error(log);
    }
    this.programs.set(key, program);
    return { key, program };
  }

  setShader(id) {
    const run = this.setShaderQueue.then(() => this.setShaderNow(id));
    this.setShaderQueue = run.catch(() => {});
    return run;
  }

  async setShaderNow(id) {
    const entry = this.shaderEntries.get(id);
    if (!entry) throw new Error('unknown shader: ' + id);
    const compiled = await this.programFor(entry);
    this.active = entry;
    this.activeKey = compiled.key;
    this.program = compiled.program;
    if (entry.defaultSpeed) this.speed = entry.defaultSpeed;
    if (entry.defaultGlow) this.glow = entry.defaultGlow;
    return entry;
  }

  makeTarget(width, height, floating) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (floating) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { gl.deleteTexture(texture); gl.deleteFramebuffer(framebuffer); return null; }
    return { texture, framebuffer, width, height, floating };
  }

  resizeTargets(width, height) {
    const kind = width + 'x' + height;
    if (kind === this.targetKind && this.readTarget && this.writeTarget) return;
    const gl = this.gl;
    for (const target of [this.readTarget, this.writeTarget]) if (target) { gl.deleteTexture(target.texture); gl.deleteFramebuffer(target.framebuffer); }
    const floating = !!gl.getExtension('EXT_color_buffer_float');
    this.readTarget = this.makeTarget(width, height, floating) || this.makeTarget(width, height, false);
    this.writeTarget = this.makeTarget(width, height, this.readTarget?.floating) || this.makeTarget(width, height, false);
    if (!this.readTarget || !this.writeTarget) throw new Error('could not allocate shader feedback framebuffers');
    this.targetKind = kind;
  }

  resizeCanvas() {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const maxTex = this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) || 4096;
    const rawW = Math.max(1, rect.width * ratio), rawH = Math.max(1, rect.height * ratio);
    const scale = Math.min(1, maxTex / rawW, maxTex / rawH, Math.sqrt(6000000 / Math.max(1, rawW * rawH)));
    const width = Math.max(1, Math.floor(rawW * scale)), height = Math.max(1, Math.floor(rawH * scale));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.resizeTargets(width, height);
    return { width, height };
  }

  updateSpectrum(telemetry) {
    const gl = this.gl;
    this.spectrumPixels.fill(0);
    if (telemetry?.frequency) this.spectrumPixels.set(telemetry.frequency.subarray(0, Math.min(1024, telemetry.frequency.length)), 0);
    if (telemetry?.waveform) {
      for (let i = 0; i < 1024; i++) this.spectrumPixels[1024 + i] = telemetry.waveform[Math.floor(i / 1024 * telemetry.waveform.length)] || 128;
    } else {
      for (let i = 0; i < 1024; i++) this.spectrumPixels[1024 + i] = 128;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.spectrumTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 2, gl.RED, gl.UNSIGNED_BYTE, this.spectrumPixels);
  }

  uniformLocations(program) {
    if (this.locations.has(program)) return this.locations.get(program);
    const gl = this.gl, names = [
      'u_time', 'u_delta', 'u_resolution', 'u_speed', 'u_glow', 'u_bass', 'u_mid', 'u_treble',
      'u_energy', 'u_beat', 'u_mood', 'u_spectrum', 'u_aiTex', 'u_aiTexPrev', 'u_aiTexMorph', 'u_aiMix', 'u_prevFrame', 'u_tex', 'u_extTex', 'u_extMix',
    ];
    const out = {};
    for (const name of names) out[name] = gl.getUniformLocation(program, name);
    this.locations.set(program, out);
    return out;
  }

  ensureCopyProgram() {
    if (this.copyProgram) return this.copyProgram;
    const gl = this.gl;
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
    const fs = compile(gl, gl.FRAGMENT_SHADER, COPY_FRAGMENT);
    const program = gl.createProgram();
    gl.attachShader(program, vs); gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'a_position');
    gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'copy shader link failed');
    this.copyProgram = program;
    return program;
  }

  bindTexture(unit, texture, location) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (location) gl.uniform1i(location, unit);
  }

  updateAiTexture(pixels, width, height) {
    if (!pixels || !width || !height) return false;
    const gl = this.gl, data = pixels instanceof Uint8Array ? pixels : new Uint8Array(pixels);
    if (data.length < width * height * 4) return false;
    const sizeKey = width + 'x' + height;
    const hadSameSize = this.aiTextureSize === sizeKey;
    gl.bindTexture(gl.TEXTURE_2D, this.aiTexture);
    if (sizeKey !== this.aiTextureSize) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      this.aiTextureSize = sizeKey;
    }
    if (!this.aiPbos) this.aiPbos = [gl.createBuffer(), gl.createBuffer()];
    const pbo = this.aiPbos[this.aiPboIndex];
    this.aiPboIndex = (this.aiPboIndex + 1) % this.aiPbos.length;
    const bytes = width * height * 4;
    if (this.aiPixels && hadSameSize) {
      gl.bindTexture(gl.TEXTURE_2D, this.aiTexturePrev);
      if (this.aiTexturePrevSize !== sizeKey) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        this.aiTexturePrevSize = sizeKey;
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, this.aiPixels);
      gl.bindTexture(gl.TEXTURE_2D, this.aiTexture);
    }
    this.aiPixels = data.slice(0, bytes);
    this.aiMorphStartedAt = performance.now();
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, pbo);
    if (pbo.size !== bytes) {
      gl.bufferData(gl.PIXEL_UNPACK_BUFFER, bytes, gl.STREAM_DRAW);
      pbo.size = bytes;
    }
    gl.bufferSubData(gl.PIXEL_UNPACK_BUFFER, 0, data.subarray(0, bytes));
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return true;
  }

  updateExternalTexture(source) {
    if (!source?.width || !source?.height) return false;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.externalTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.externalTextureSize = source.width + 'x' + source.height;
    gl.bindTexture(gl.TEXTURE_2D, null);
    return true;
  }

  performanceStats() {
    const samples = this.frameTimes.filter(x => x > 0).sort((a, b) => a - b);
    if (!samples.length) return { frames: 0, avgMs: 0, p95Ms: 0, p99Ms: 0, fps: 0 };
    const pick = q => samples[Math.min(samples.length - 1, Math.floor(samples.length * q))];
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
    const elapsedSeconds = Math.max(0.001, (performance.now() - this.startedAt) / 1000);
    return { frames: this.frameNumber, samples: samples.length, avgMs: +avg.toFixed(3), p95Ms: +pick(0.95).toFixed(3), p99Ms: +pick(0.99).toFixed(3), fps: +(this.frameNumber / elapsedSeconds).toFixed(1) };
  }

  render(telemetry = null, controls = {}) {
    const renderStarted = performance.now();
    if (!this.program || !this.active) return false;
    const gl = this.gl;
    const { width, height } = this.resizeCanvas();
    const now = performance.now();
    const rawDelta = this.lastAt ? (now - this.lastAt) / 1000 : 1 / 60;
    const delta = Math.max(0.004, Math.min(0.033, rawDelta));
    this.lastAt = now;
    if (controls.speed != null) this.speed = controls.speed;
    if (controls.glow != null) this.glow = controls.glow;
    if (controls.aiMix != null) this.aiMix = controls.aiMix;
    if (controls.externalMix != null) this.externalMix = controls.externalMix;
    if (controls.externalSource) this.updateExternalTexture(controls.externalSource);
    this.updateSpectrum(telemetry);

    const bands = telemetry?.bands || {};
    if (this.externalMix < 0.999) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.writeTarget.framebuffer);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    const u = this.uniformLocations(this.program);
    if (u.u_time) gl.uniform1f(u.u_time, ((now - this.startedAt) / 1000) * this.speed);
    if (u.u_delta) gl.uniform1f(u.u_delta, delta);
    if (u.u_resolution) gl.uniform2f(u.u_resolution, width, height);
    if (u.u_speed) gl.uniform1f(u.u_speed, this.speed);
    if (u.u_glow) gl.uniform1f(u.u_glow, this.glow);
    if (u.u_bass) gl.uniform1f(u.u_bass, bands.bass || 0);
    if (u.u_mid) gl.uniform1f(u.u_mid, bands.mid || 0);
    if (u.u_treble) gl.uniform1f(u.u_treble, bands.treble || 0);
    if (u.u_energy) gl.uniform1f(u.u_energy, telemetry?.energy_rms || 0);
    if (u.u_beat) gl.uniform1f(u.u_beat, telemetry?.beat_impulse || 0);
    if (u.u_mood) gl.uniform1f(u.u_mood, telemetry?.mood_slow || 0);
    if (u.u_aiMix) gl.uniform1f(u.u_aiMix, this.aiMix);
    this.bindTexture(0, this.spectrumTexture, u.u_spectrum);
    this.bindTexture(1, this.aiTexture, u.u_aiTex);
    this.bindTexture(2, this.readTarget.texture, u.u_prevFrame);
    this.bindTexture(3, this.aiTexturePrev, u.u_aiTexPrev);
    if (u.u_aiTexMorph) gl.uniform1f(u.u_aiTexMorph, this.aiMorphStartedAt ? Math.min(1, (now - this.aiMorphStartedAt) / 400) : 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    const copy = this.ensureCopyProgram();
    gl.useProgram(copy);
    gl.bindVertexArray(this.vao);
    const cu = this.uniformLocations(copy);
    this.bindTexture(0, this.writeTarget.texture, cu.u_tex);
    this.bindTexture(1, this.externalTexture, cu.u_extTex);
    if (cu.u_extMix) gl.uniform1f(cu.u_extMix, this.externalMix);
    if (cu.u_glow) gl.uniform1f(cu.u_glow, this.glow);
    if (cu.u_time) gl.uniform1f(cu.u_time, ((now - this.startedAt) / 1000) * this.speed);
    if (cu.u_resolution) gl.uniform2f(cu.u_resolution, width, height);
    if (cu.u_bass) gl.uniform1f(cu.u_bass, bands.bass || 0);
    if (cu.u_mid) gl.uniform1f(cu.u_mid, bands.mid || 0);
    if (cu.u_treble) gl.uniform1f(cu.u_treble, bands.treble || 0);
    if (cu.u_beat) gl.uniform1f(cu.u_beat, telemetry?.beat_impulse || 0);
    if (cu.u_mood) gl.uniform1f(cu.u_mood, telemetry?.mood_slow || 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    const swap = this.readTarget;
    this.readTarget = this.writeTarget;
    this.writeTarget = swap;
    this.frameNumber++;
    this.frameTimes[this.frameTimeCursor] = performance.now() - renderStarted;
    this.frameTimeCursor = (this.frameTimeCursor + 1) % 600;
    return true;
  }

  dispose() {
    const gl = this.gl;
    for (const program of this.programs.values()) gl.deleteProgram(program);
    this.programs.clear();
    if (this.copyProgram) gl.deleteProgram(this.copyProgram);
    for (const target of [this.readTarget, this.writeTarget]) if (target) { gl.deleteTexture(target.texture); gl.deleteFramebuffer(target.framebuffer); }
    gl.deleteTexture(this.spectrumTexture);
    gl.deleteTexture(this.aiTexture);
    gl.deleteTexture(this.aiTexturePrev);
    gl.deleteTexture(this.externalTexture);
    if (this.aiPbos) for (const pbo of this.aiPbos) gl.deleteBuffer(pbo);
    gl.deleteVertexArray(this.vao);
  }
}

window.SoranixShaderCore = SoranixShaderCore;
window.SORANIX_SHADER_MANIFEST = [...BUILTIN_SHADERS, ...(window.SORANIX_SHADER_PACK || [])].map(({ source, ...entry }) => entry);
window.soranixNormalizeShaderSource = normalizeShaderSource;
})();
