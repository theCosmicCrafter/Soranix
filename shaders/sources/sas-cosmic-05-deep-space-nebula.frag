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



// -----------------------------------------------------------------------------
// 🌌 Deep Space Volumetric Nebula: Multi-Scale Ionization & Pillars of Creation
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453123); }

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = p * 2.04 + vec2(1.7, 5.2);
        a *= 0.5;
    }
    return v;
}

// Crisp pinpoint stars
float stars(vec2 uv, float scale) {
    vec2 p = uv * scale;
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    vec2 rnd = hash2(id);
    float d = length(gv - (rnd - 0.5) * 0.7);
    return smoothstep(0.06, 0.005, d) * hash(id + 13.7);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.08;
    
    // Deep space background with twinkling stars
    vec3 col = vec3(0.004, 0.007, 0.015);
    col += vec3(0.8, 0.9, 1.0) * stars(uv, 40.0) * 0.6;
    col += vec3(0.9, 0.95, 1.0) * stars(uv, 80.0) * 0.4;
    col += vec3(0.95, 0.98, 1.0) * stars(uv, 160.0) * 0.25;
    
    // Multi-octave domain warped nebula gas
    vec2 p = uv * 1.8;
    vec2 q = vec2(fbm(p + vec2(t * 0.3, 0.0)), fbm(p + vec2(5.2, t * 0.2)));
    vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2)), fbm(p + 3.0 * q + vec2(8.3, 2.8)));
    
    float gasDensity = fbm(p + 1.6 * r);
    
    // Emission lines: H-alpha crimson, [O III] cyan/teal, [S II] golden amber
    vec3 hAlpha = vec3(0.95, 0.12, 0.32); // Hydrogen alpha 656.3nm
    vec3 oIII = vec3(0.08, 0.85, 0.82);   // Doubly ionized oxygen 500.7nm
    vec3 sII = vec3(0.95, 0.65, 0.12);    // Sulfur II
    
    vec3 emission = mix(hAlpha, oIII, smoothstep(0.3, 0.7, gasDensity));
    emission = mix(emission, sII, pow(q.x, 2.0) * 0.5);
    
    // Dark dust absorption lanes (Pillars of Creation silhouettes / Bok globules)
    float darkDust = fbm(p * 2.2 + vec2(3.1, -t * 0.15));
    float dustSilhouette = smoothstep(0.42, 0.72, darkDust);
    
    vec3 nebulaCol = emission * pow(gasDensity, 1.6) * 2.4;
    nebulaCol *= (1.0 - dustSilhouette * 0.88); // Dark filament extinction
    
    // Embedded newborn protostars illuminating surrounding gas
    vec2 star1 = vec2(0.25, 0.15);
    vec2 star2 = vec2(-0.35, -0.2);
    float dS1 = length(uv - star1);
    float dS2 = length(uv - star2);
    
    nebulaCol += vec3(0.9, 0.95, 1.0) * (0.015 / (dS1 + 0.02)) * 1.4;
    nebulaCol += vec3(0.7, 0.9, 1.0) * (0.01 / (dS2 + 0.02)) * 1.0;
    
    col += nebulaCol;
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}