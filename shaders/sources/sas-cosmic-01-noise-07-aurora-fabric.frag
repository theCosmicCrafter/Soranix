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
// 🌌 Photorealistic Aurora Borealis Over Calm Icy Fjord Lake
// -----------------------------------------------------------------------------

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }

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

vec3 getAurora(vec2 p, float t) {
    vec3 col = vec3(0.0);
    for (float i = 0.0; i < 3.0; i++) {
        vec2 q = p + vec2(i * 1.2, i * 0.35);
        float wave = sin(q.x * 2.2 + t * 0.7 + i * 1.8) * 0.22;
        wave += noise(vec2(q.x * 3.5 + t * 0.3, t * 0.15)) * 0.18;
        
        float dist = abs(q.y - wave - 0.2 - i * 0.15);
        float curtain = exp(-dist * 10.0);
        
        // Emerald oxygen lower border, violet nitrogen upper fringe
        vec3 auroraCol = mix(vec3(0.1, 0.95, 0.35), vec3(0.7, 0.15, 0.85), smoothstep(0.0, 0.28, q.y - wave));
        col += auroraCol * curtain * (1.1 - i * 0.2);
    }
    return col;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.35;
    
    vec3 col = vec3(0.004, 0.008, 0.018);
    float horizon = -0.15;
    
    if (uv.y > horizon) {
        col += vec3(0.85, 0.92, 1.0) * stars(uv, 45.0) * 0.65;
        col += getAurora(uv, t) * 1.8;
        
        float mHeight = horizon + sin(uv.x * 2.5) * 0.08 + sin(uv.x * 6.0) * 0.035;
        if (uv.y < mHeight) {
            col = vec3(0.004, 0.006, 0.012);
        }
    } else {
        vec2 waterUV = uv;
        waterUV.y = horizon + (horizon - waterUV.y);
        waterUV.x += sin(uv.y * 60.0 + t * 3.5) * 0.012;
        
        vec3 refl = getAurora(waterUV, t) * 0.85;
        vec3 deepLake = vec3(0.003, 0.008, 0.018);
        col = mix(deepLake, refl, 0.72);
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}