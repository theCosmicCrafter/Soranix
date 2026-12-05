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
// 🕸️ Large-Scale Structure Cosmic Web: Gossamer Dark Matter Filaments & Voids
// -----------------------------------------------------------------------------

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453123); }

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float ridgeNoise(vec2 p) {
    return 1.0 - abs(noise(p) * 2.0 - 1.0);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.08;
    
    vec2 p = uv * 3.8 + vec2(t * 0.04, 0.0);
    vec3 col = vec3(0.003, 0.005, 0.012); // Cosmic void dark background
    
    // Multi-tier filament network
    float r1 = ridgeNoise(p);
    float r2 = ridgeNoise(p * 2.2 + vec2(1.7, 3.4));
    float r3 = ridgeNoise(p * 4.5 + vec2(5.2, 1.9));
    
    // Thin, delicate filaments
    float filament1 = pow(r1 * r2, 3.2) * 1.8;
    float filament2 = pow(r2 * r3, 3.8) * 1.2;
    
    // Galaxy supercluster nodes at intersections
    float nodes = pow(r1 * r2 * r3, 5.0) * 4.5;
    
    vec3 dmColor = mix(vec3(0.05, 0.35, 0.75), vec3(0.08, 0.8, 0.95), r1);
    vec3 clusterColor = vec3(1.0, 0.92, 0.7);
    
    col += dmColor * (filament1 + filament2);
    col += clusterColor * nodes;
    
    // Infalling micro-galaxies
    for (float i = 0.0; i < 40.0; i++) {
        vec2 gPos = hash2(vec2(i, 8.4)) * 3.8 - 1.9;
        float dG = length(uv - gPos * 0.5);
        col += vec3(0.9, 0.95, 1.0) * (0.00045 / (dG + 0.0012));
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}