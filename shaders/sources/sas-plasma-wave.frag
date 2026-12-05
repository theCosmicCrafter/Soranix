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

vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * 2.0;
  uv.x *= u_resolution.x / u_resolution.y;
  float t = u_time * 0.8;
  
  float v = 0.0;
  v += sin(uv.x * 3.0 + t);
  v += sin(uv.y * 3.0 + t * 1.1);
  v += sin((uv.x + uv.y) * 3.0 + t * 0.9);
  float r = sqrt(uv.x * uv.x + uv.y * uv.y);
  v += sin(r * 5.0 - t * 1.3);
  v += sin(atan(uv.y, uv.x) * 4.0 + t * 0.7);
  v = (v + 5.0) / 10.0;
  
  vec3 col = hsv2rgb(vec3(v + t * 0.05, 0.85, 0.95));
  col += hsv2rgb(vec3(v * 0.5 + 0.5 + t * 0.03, 0.7, 1.0)) * 0.3;
  
  fragColor = vec4(col, 1.0);
}