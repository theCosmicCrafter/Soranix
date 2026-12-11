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
// ✨ Cosmic Deep-Sky Starfield: Multi-Magnitude Stars & Milky Way Galactic Dust
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

vec2 hash2(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453123);
}

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// Layered star generator with stellar classification colors
vec3 starLayer(vec2 uv, float scale, float t, float speed) {
    vec2 p = uv * scale + vec2(0.0, t * speed);
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    
    vec2 rnd = hash2(id);
    vec2 offset = (rnd - 0.5) * 0.8;
    float d = length(gv - offset);
    
    float size = hash(id + 13.7);
    float twinkle = 0.6 + 0.4 * sin(t * (3.0 + size * 7.0) + rnd.x * 6.28);
    
    // Spectral classification color based on star temperature
    vec3 starCol;
    if (size > 0.88) {
        starCol = vec3(0.65, 0.8, 1.0);  // Blue-white giant (Class O/B)
    } else if (size > 0.5) {
        starCol = vec3(0.95, 0.98, 1.0); // White star (Class A)
    } else if (size > 0.2) {
        starCol = vec3(1.0, 0.92, 0.72); // Solar yellow (Class G)
    } else {
        starCol = vec3(1.0, 0.55, 0.35); // Cool red dwarf (Class M)
    }
    
    // Core pinpoint star
    float star = smoothstep(0.08, 0.005, d) * size * twinkle;
    
    // Anamorphic diffraction flare on bright stars
    if (size > 0.85) {
        vec2 dSpike = abs(gv - offset);
        float spikeX = exp(-dSpike.y * 80.0) * exp(-dSpike.x * 3.5);
        float spikeY = exp(-dSpike.x * 80.0) * exp(-dSpike.y * 3.5);
        star += (spikeX + spikeY) * 0.35 * twinkle;
    }
    
    return starCol * star;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.15;
    
    // Milky Way galactic dust band crossing the sky diagonally
    vec2 mwUV = rot(-0.6) * uv;
    float mwBand = exp(-pow(mwUV.y * 2.2, 2.0));
    float mwDust = noise(mwUV * 4.0) * 0.6 + noise(mwUV * 8.0) * 0.4;
    vec3 mwColor = mix(vec3(0.015, 0.02, 0.04), vec3(0.09, 0.08, 0.14), mwDust);
    mwColor += vec3(0.12, 0.08, 0.15) * pow(mwDust, 2.0);
    
    vec3 col = mwColor * mwBand * 1.5;
    
    // 4 Layers of stars with parallax depth
    col += starLayer(uv, 32.0, t, 0.05);  // Foreground bright stars
    col += starLayer(uv, 64.0, t, 0.03);  // Midground stars
    col += starLayer(uv, 128.0, t, 0.015); // Dense field stars
    col += starLayer(uv, 240.0, t, 0.008); // Micro background stars
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}