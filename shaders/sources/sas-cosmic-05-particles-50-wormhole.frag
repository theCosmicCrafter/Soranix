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
// 🌌 Interstellar Spherical Wormhole: Throat to Universe B & Pinpoint Stars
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

float stars(vec2 uv, float scale) {
    vec2 p = uv * scale;
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    vec2 rnd = hash2(id);
    float d = length(gv - (rnd - 0.5) * 0.7);
    return smoothstep(0.06, 0.005, d) * hash(id + 11.3);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.3;
    
    float r = length(uv);
    float rThroat = 0.42;
    
    vec3 col = vec3(0.0);
    
    if (r < rThroat) {
        // Looking through into UNIVERSE B!
        float innerDistortion = sqrt(1.0 - pow(r / rThroat, 2.0));
        vec2 uvB = uv / (innerDistortion * 1.5 + 0.5);
        uvB = rot(t * 0.35) * uvB;
        
        vec3 nebulaB = mix(vec3(0.05, 0.4, 0.3), vec3(0.4, 0.1, 0.5), noise(uvB * 3.5 + t * 0.1));
        col = nebulaB;
        col += vec3(0.7, 1.0, 0.85) * stars(uvB, 40.0) * 0.9;
        
        // Caustic throat rim flare
        float rimCaustic = pow(r / rThroat, 10.0);
        col += vec3(0.5, 0.85, 1.0) * rimCaustic * 2.2;
    } else {
        // In UNIVERSE A!
        float deflection = pow(rThroat / r, 2.8) * 0.55;
        vec2 uvA = uv * (1.0 + deflection);
        uvA = rot(-t * 0.12) * uvA;
        
        col = vec3(0.004, 0.006, 0.012);
        col += vec3(0.85, 0.92, 1.0) * stars(uvA, 45.0) * 0.65;
        
        // Einstein ring around wormhole rim
        float einsteinRing = exp(-pow(r - rThroat, 2.0) * 500.0);
        col += vec3(0.65, 0.85, 1.0) * einsteinRing * 2.5;
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}