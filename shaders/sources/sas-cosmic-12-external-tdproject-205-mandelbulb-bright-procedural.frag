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
// 🎛️ TouchDesigner Turing Reaction-Diffusion & Liquid Video Feedback (TD-205)
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.35;
    
    // Liquid feedback spiral domain warping
    vec2 p = uv * 3.5;
    for (int i = 0; i < 4; i++) {
        p = rot(t * 0.08 + float(i)) * p;
        vec2 warp = vec2(noise(p + vec2(0.0, t * 0.2)), noise(p + vec2(3.1, -t * 0.15)));
        p += warp * 0.75;
    }
    
    // Turing skin pattern ridges
    float turing = sin(p.x * 4.0) * sin(p.y * 4.0);
    turing = abs(turing);
    turing = smoothstep(0.1, 0.45, turing);
    
    // Iridescent psychedelic color cycling
    vec3 col = 0.5 + 0.5 * cos(6.28 * (turing * 1.5 + t * 0.2 + vec3(0.0, 0.33, 0.67)));
    col *= turing * 1.8;
    
    // Edge highlights
    col += vec3(1.0) * pow(turing, 8.0) * 0.5;
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}