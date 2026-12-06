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

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float map(vec3 p) {
  float t = u_time * 1.2;
  float d = length(p) - 0.7;
  
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float angle = t * (0.8 + fi * 0.3) + fi * 1.57;
    float rad = 1.0 + sin(t + fi) * 0.3;
    vec3 dropletPos = vec3(cos(angle) * rad, sin(angle * 1.3) * 0.5, sin(angle) * rad);
    float drop = length(p - dropletPos) - (0.35 + sin(t * 2.0 + fi) * 0.1);
    d = smin(d, drop, 0.45);
  }
  return d;
}

vec3 calcNormal(vec3 p) {
  float e = 0.002;
  return normalize(vec3(
    map(p + vec3(e, 0, 0)) - map(p - vec3(e, 0, 0)),
    map(p + vec3(0, e, 0)) - map(p - vec3(0, e, 0)),
    map(p + vec3(0, 0, e)) - map(p - vec3(0, 0, e))
  ));
}

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0) * 2.0;
  float t = u_time;
  
  vec3 ro = vec3(0.0, 0.0, -3.2);
  vec3 rd = normalize(vec3(uv, 1.5));
  
  float d = 0.0, maxD = 8.0;
  for (int i = 0; i < 60; i++) {
    float h = map(ro + rd * d);
    if (h < 0.001 || d > maxD) break;
    d += h;
  }
  
  vec3 col = vec3(0.04, 0.05, 0.08);
  if (d < maxD) {
    vec3 p = ro + rd * d;
    vec3 n = calcNormal(p);
    vec3 ref = reflect(rd, n);
    
    vec3 skyGrad = mix(vec3(0.05, 0.15, 0.3), vec3(0.8, 0.9, 1.0), ref.y * 0.5 + 0.5);
    float light1 = pow(max(0.0, dot(ref, normalize(vec3(1.0, 1.0, -0.5)))), 32.0);
    float light2 = pow(max(0.0, dot(ref, normalize(vec3(-1.0, -0.5, 0.8)))), 16.0);
    
    col = skyGrad * 0.7 + vec3(light1) * 1.5 + vec3(0.3, 0.8, 1.0) * light2 * 0.6;
    float fresnel = pow(1.0 - max(0.0, dot(-rd, n)), 3.0);
    col += vec3(0.4, 0.8, 1.0) * fresnel * 0.8;
  }
  
  fragColor = vec4(col, 1.0);
}