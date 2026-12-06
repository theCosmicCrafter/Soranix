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

float sdSphere(vec3 p, float r) { return length(p) - r; }
float sdTorus(vec3 p, vec2 t) { vec2 q = vec2(length(p.xz) - t.x, p.y); return length(q) - t.y; }

float map(vec3 p) {
  float t = u_time;
  float blend = sin(t) * 0.5 + 0.5;
  float s = sdSphere(p, 0.8);
  float tor = sdTorus(p, vec2(0.8, 0.3));
  return mix(s, tor, blend);
}

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0) * 2.0;
  vec3 ro = vec3(0.0, 0.0, -2.5);
  vec3 rd = normalize(vec3(uv, 1.5));
  
  float d = 0.0;
  for(int i=0; i<50; i++) {
    float h = map(ro + rd * d);
    if (h < 0.001 || d > 8.0) break;
    d += h;
  }
  
  vec3 col = vec3(0.03, 0.05, 0.08);
  if (d < 8.0) {
    vec3 p = ro + rd * d;
    vec3 n = normalize(vec3(map(p + vec3(0.001,0,0)) - map(p - vec3(0.001,0,0)),
                            map(p + vec3(0,0.001,0)) - map(p - vec3(0,0.001,0)),
                            map(p + vec3(0,0,0.001)) - map(p - vec3(0,0,0.001))));
    float diff = max(0.0, dot(n, normalize(vec3(1.0, 1.0, -0.8))));
    col = mix(vec3(0.2, 0.6, 1.0), vec3(1.0, 0.3, 0.7), sin(u_time + p.x) * 0.5 + 0.5) * diff;
  }
  fragColor = vec4(col, 1.0);
}