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

vec2 hash2(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  uv.x *= u_resolution.x / u_resolution.y;
  uv *= 5.0;
  float t = u_time * 0.8;
  
  vec2 i = floor(uv), f = fract(uv);
  float m1 = 8.0, m2 = 8.0;
  vec2 mg, mr;
  
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash2(i + g);
      o = 0.5 + 0.45 * sin(t * 0.6 + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < m1) { m2 = m1; m1 = d; mr = r; mg = g; }
      else if (d < m2) { m2 = d; }
    }
  }
  
  float edge = m2 - m1;
  float border = 1.0 - smoothstep(0.0, 0.08, sqrt(edge));
  vec3 id = vec3(hash2(i + mg), fract(hash2(i + mg).x * 13.7));
  
  vec3 col = vec3(0.02, 0.05, 0.1);
  col += id * 0.3 * smoothstep(0.5, 1.0, 1.0 - sqrt(m1));
  vec3 glow = mix(vec3(0.1, 0.5, 1.0), vec3(1.0, 0.3, 0.8), id.z);
  col += glow * border * 1.5;
  col += glow * 0.2 * pow(1.0 - sqrt(m1), 3.0);
  
  fragColor = vec4(col, 1.0);
}