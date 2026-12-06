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

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  vec2 grid = floor(uv * 48.0);
  float t = floor(u_time * 4.0);
  
  // Cellular evolutionary noise
  float cell = step(0.68, hash(grid + vec2(t * 0.1, t * 0.05)));
  float glow = sin(u_time * 2.0 + grid.x * 0.2 + grid.y * 0.2) * 0.5 + 0.5;
  
  vec3 col = vec3(0.02, 0.04, 0.08);
  vec3 cellColor = mix(vec3(0.1, 0.9, 0.5), vec3(0.2, 0.6, 1.0), glow);
  col += cellColor * cell;
  
  // Grid line overlay
  vec2 f = fract(uv * 48.0);
  float border = step(0.92, f.x) + step(0.92, f.y);
  col = mix(col, vec3(0.05, 0.15, 0.25), border * 0.4);
  
  fragColor = vec4(col, 1.0);
}