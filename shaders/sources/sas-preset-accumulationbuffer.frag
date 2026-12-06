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

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * 2.0;
  uv.x *= u_resolution.x / u_resolution.y;
  float t = u_time * 2.0;
  
  vec3 col = vec3(0.01, 0.01, 0.03);
  for (float i = 0.0; i < 30.0; i++) {
    float fi = i / 30.0;
    float ti = t - fi * 0.8;
    vec2 pos = vec2(sin(ti * 1.7 + fi * 0.5), cos(ti * 2.3 - fi * 0.3)) * 0.7;
    float d = length(uv - pos);
    float glow = 0.006 / (d + 0.006);
    col += mix(vec3(0.0, 0.9, 1.0), vec3(0.9, 0.2, 0.8), fi) * glow * (1.0 - fi * 0.7);
  }
  
  fragColor = vec4(col, 1.0);
}