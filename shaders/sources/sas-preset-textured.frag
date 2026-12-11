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
  vec2 uv = gl_FragCoord.xy / u_resolution * 20.0;
  float t = u_time * 0.5;
  float weave = sin(uv.x * 6.28 + sin(uv.y + t)) * sin(uv.y * 6.28 + cos(uv.x - t));
  vec3 col = mix(vec3(0.1, 0.2, 0.35), vec3(0.8, 0.9, 1.0), weave * 0.5 + 0.5);
  fragColor = vec4(col, 1.0);
}