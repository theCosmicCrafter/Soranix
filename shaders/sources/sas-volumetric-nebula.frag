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

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise3(vec3 x) {
  vec3 p = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(p + vec3(0,0,0)), hash3(p + vec3(1,0,0)), f.x),
        mix(hash3(p + vec3(0,1,0)), hash3(p + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(p + vec3(0,0,1)), hash3(p + vec3(1,0,1)), f.x),
        mix(hash3(p + vec3(0,1,1)), hash3(p + vec3(1,1,1)), f.x), f.y), f.z);
}

float fbm(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p *= 2.0; a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0);
  float t = u_time * 0.15;
  
  vec3 ro = vec3(0.0, 0.0, -2.5);
  vec3 rd = normalize(vec3(uv, 1.2));
  
  vec4 acc = vec4(0.0);
  float d = 0.5;
  
  for (int i = 0; i < 40; i++) {
    if (acc.a > 0.95 || d > 4.5) break;
    vec3 p = ro + rd * d;
    float density = fbm(p * 1.5 + vec3(0.0, 0.0, t)) - 0.3;
    
    if (density > 0.0) {
      vec3 col = mix(vec3(0.1, 0.4, 0.9), vec3(0.9, 0.2, 0.6), clamp(density * 2.0, 0.0, 1.0));
      col += vec3(1.0, 0.8, 0.4) * pow(density, 3.0) * 2.0;
      float alpha = density * 0.18;
      acc.rgb += (1.0 - acc.a) * col * alpha;
      acc.a += alpha;
    }
    d += 0.08;
  }
  
  vec2 starUV = gl_FragCoord.xy / u_resolution * 90.0;
  float star = step(0.993, fract(sin(dot(floor(starUV), vec2(127.1, 311.7))) * 43758.5453));
  acc.rgb += (1.0 - acc.a) * vec3(star) * 0.9;
  
  fragColor = vec4(acc.rgb, 1.0);
}