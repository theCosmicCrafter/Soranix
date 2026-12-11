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

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  vec2 m = u_mouse.xy;
  float dist = length(uv - m);
  float ripple = sin(dist * 30.0 - u_time * 5.0) * 0.5 + 0.5;
  vec3 col = mix(vec3(0.05, 0.1, 0.2), vec3(0.2, 0.9, 0.8), ripple);
  col += vec3(1.0, 0.8, 0.3) * exp(-dist * 12.0);
  fragColor = vec4(col, 1.0);
}