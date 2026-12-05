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

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0) * 2.0;
  float t = u_time * 1.5;
  
  vec3 col = vec3(0.08, 0.02, 0.14);
  float horizon = -0.05;
  
  vec2 sunUV = uv - vec2(0.0, 0.25);
  float sunDist = length(sunUV);
  if (sunDist < 0.45) {
    vec3 sunCol = mix(vec3(1.0, 0.9, 0.2), vec3(0.95, 0.1, 0.5), (sunUV.y + 0.45) / 0.9);
    float cut = step(0.35, fract(sunUV.y * 14.0));
    if (sunUV.y < 0.1 || cut > 0.0) {
      col = sunCol * 1.3;
    }
  }
  
  col += vec3(0.9, 0.2, 0.6) * exp(-sunDist * 3.5) * 0.8;
  
  if (uv.y < horizon) {
    float z = 1.0 / (horizon - uv.y);
    vec2 gridPos = vec2(uv.x * z * 0.7, z + t);
    
    vec2 grid = abs(fract(gridPos - 0.5) - 0.5) / 0.035;
    float line = min(grid.x, grid.y);
    float gridVal = 1.0 - min(line, 1.0);
    
    vec3 gridCol = mix(vec3(0.0, 0.9, 1.0), vec3(0.9, 0.1, 0.7), sin(z * 0.3) * 0.5 + 0.5);
    col = mix(vec3(0.05, 0.0, 0.1), gridCol * 1.6, gridVal);
    col = mix(col, vec3(0.8, 0.1, 0.5), clamp(1.0 / (z * 0.15 + 1.0), 0.0, 0.8));
  }
  
  fragColor = vec4(col, 1.0);
}