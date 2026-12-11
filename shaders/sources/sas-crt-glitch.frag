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

vec2 barrelDistort(vec2 uv, float k) {
  vec2 cc = uv - 0.5;
  float dist = dot(cc, cc);
  return uv + cc * dist * k;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float t = u_time;
  
  uv = barrelDistort(uv, 0.18);
  
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.01, 0.01, 0.02, 1.0);
    return;
  }
  
  float glitchLine = step(0.97, fract(sin(floor(uv.y * 30.0 + t * 4.0)) * 43758.5453));
  float glitchShift = glitchLine * sin(t * 30.0) * 0.02;
  
  float r = sin((uv.x + glitchShift + 0.003) * 12.0 + t * 2.0) * 0.5 + 0.5;
  float g = sin((uv.x + glitchShift) * 12.0 + t * 2.0) * 0.5 + 0.5;
  float b = sin((uv.x + glitchShift - 0.003) * 12.0 + t * 2.0) * 0.5 + 0.5;
  
  vec3 col = vec3(r, g, b);
  float grid = step(0.92, fract(uv.x * 20.0)) + step(0.92, fract(uv.y * 20.0));
  col = mix(col, vec3(0.0, 1.0, 0.6), grid * 0.35);
  
  float scanline = sin(uv.y * u_resolution.y * 1.5 + t * 10.0) * 0.15 + 0.85;
  col *= scanline;
  
  float mask = mod(gl_FragCoord.x, 3.0);
  if (mask < 1.0) col.gb *= 0.65;
  else if (mask < 2.0) col.rb *= 0.65;
  else col.rg *= 0.65;
  
  float vig = uv.x * (1.0 - uv.x) * uv.y * (1.0 - uv.y) * 16.0;
  col *= clamp(pow(vig, 0.35), 0.0, 1.0);
  
  fragColor = vec4(col, 1.0);
}