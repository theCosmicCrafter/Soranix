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
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * 2.5;
  uv.x *= u_resolution.x / u_resolution.y;
  float t = u_time * 1.5;
  
  vec3 col = vec3(0.01, 0.02, 0.04);
  for (float i = 0.0; i < 40.0; i++) {
    float fi = i / 40.0;
    float time = t + fi * 6.2831;
    vec2 p = vec2(sin(time * 3.0), cos(time * 2.0 + sin(t * 0.2))) * 0.8;
    float dist = length(uv - p);
    col += vec3(0.1, 0.7, 1.0) * (0.008 / (dist + 0.008)) * (1.0 - fi);
    col += vec3(0.9, 0.1, 0.5) * (0.004 / (dist + 0.004)) * fi;
  }
  
  fragColor = vec4(col, 1.0);
}