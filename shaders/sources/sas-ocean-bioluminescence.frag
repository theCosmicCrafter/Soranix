#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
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

uniform vec2 u_mouse;
uniform float u_intensity;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.0; a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0) * 2.0;
  float t = u_time * 0.8;
  
  float horizon = -0.1;
  if (uv.y > horizon) {
    vec3 sky = mix(vec3(0.01, 0.03, 0.08), vec3(0.005, 0.01, 0.03), (uv.y - horizon) * 1.5);
    vec2 starUV = gl_FragCoord.xy / u_resolution * 70.0;
    float star = step(0.992, hash(floor(starUV))) * smoothstep(0.98, 1.0, noise(floor(starUV)));
    sky += vec3(star) * (0.6 + 0.4 * sin(t * 3.0 + hash(floor(starUV)) * 6.28));
    fragColor = vec4(sky, 1.0);
    return;
  }
  
  float z = 1.0 / (horizon - uv.y);
  vec2 oceanPos = vec2(uv.x * z * 0.8, z);
  
  float w1 = sin(oceanPos.x * 2.0 + t * 2.0 + oceanPos.y * 1.5) * 0.4;
  float w2 = sin(oceanPos.x * -1.2 + t * 1.6 + oceanPos.y * 2.2) * 0.25;
  float wave = w1 + w2 + fbm(oceanPos * 1.5 - vec2(0.0, t)) * 0.35;
  
  vec3 deepWater = vec3(0.005, 0.03, 0.08);
  vec3 shallowWater = vec3(0.01, 0.12, 0.18);
  vec3 col = mix(deepWater, shallowWater, clamp(wave * 0.5 + 0.5, 0.0, 1.0));
  
  float plankton = pow(max(0.0, wave + 0.2), 3.0) * (0.5 + 0.5 * sin(oceanPos.x * 5.0 + oceanPos.y * 3.0 + t * 4.0));
  vec3 biolum = mix(vec3(0.0, 0.95, 0.85), vec3(0.1, 0.5, 1.0), sin(t + oceanPos.x) * 0.5 + 0.5);
  col += biolum * plankton * 2.2 * (u_intensity > 0.0 ? u_intensity : 1.0);
  
  float foam = smoothstep(0.55, 0.75, wave + noise(oceanPos * 8.0 + t));
  col = mix(col, vec3(0.85, 1.0, 0.98), foam * 0.7);
  col = mix(col, vec3(0.01, 0.03, 0.08), clamp(z * 0.04, 0.0, 0.9));
  
  fragColor = vec4(col, 1.0);
}