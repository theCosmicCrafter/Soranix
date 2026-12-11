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

float map(vec3 p) {
  float t = u_time * 0.3;
  p += vec3(sin(t * 0.5), cos(t * 0.3), t);
  p *= 1.8;
  float gyroid = dot(sin(p), cos(p.yzx));
  float gyroid2 = dot(sin(p * 2.0 + t), cos(p.yzx * 2.0));
  return (abs(gyroid + gyroid2 * 0.3) - 0.25) / 1.8;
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
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0);
  float t = u_time * 0.3;
  
  vec3 ro = vec3(0.0, 0.0, -3.0);
  vec3 rd = normalize(vec3(uv, 1.2));
  
  mat2 rot = mat2(cos(t * 0.2), sin(t * 0.2), -sin(t * 0.2), cos(t * 0.2));
  ro.xz *= rot; rd.xz *= rot;
  
  float d = 0.0, maxD = 16.0;
  for (int i = 0; i < 70; i++) {
    float h = map(ro + rd * d);
    if (h < 0.001 || d > maxD) break;
    d += h * 0.8;
  }
  
  vec3 col = vec3(0.02, 0.01, 0.04);
  if (d < maxD) {
    vec3 p = ro + rd * d;
    vec3 n = calcNormal(p);
    vec3 lightDir = normalize(vec3(0.5, 0.8, -0.5));
    float diff = max(0.0, dot(n, lightDir));
    float ao = clamp(map(p + n * 0.15) / 0.15, 0.0, 1.0);
    
    vec3 baseColor = mix(vec3(0.6, 0.15, 0.9), vec3(0.1, 0.7, 0.95), sin(p.z * 0.8 + t) * 0.5 + 0.5);
    col = baseColor * (diff * 0.7 + 0.3) * ao;
    
    float rim = pow(1.0 - max(0.0, dot(n, -rd)), 3.0);
    col += vec3(0.4, 0.9, 1.0) * rim * 0.6;
    col = mix(col, vec3(0.03, 0.02, 0.06), 1.0 - exp(-d * 0.18));
  }
  
  fragColor = vec4(col, 1.0);
}