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
// 🔥 Roaring Volumetric Flame Inferno: Curl Noise Turbulence & Burning Embers
// -----------------------------------------------------------------------------

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.08 + vec2(2.1, 5.7);
        a *= 0.5;
    }
    return v;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 1.6;
    
    vec3 col = vec3(0.008, 0.005, 0.004);
    vec2 p = uv + vec2(0.0, 0.45);
    
    // Convective upward velocity + curl noise displacement
    vec2 flow = p * vec2(2.2, 1.6);
    flow.y -= t * 1.4;
    flow.x += sin(flow.y * 2.5 + t) * 0.3;
    
    float turb = fbm(flow);
    
    // Smooth teardrop fire envelope
    float r = length(vec2(p.x * 1.6, p.y * 0.8));
    float envelope = (1.0 - r) * (1.0 - p.y * 0.75);
    envelope += (turb - 0.48) * 0.85;
    
    if (envelope > 0.0 && p.y > -0.15) {
        vec3 flameCol;
        if (envelope > 0.65) {
            flameCol = mix(vec3(1.0, 0.55, 0.05), vec3(1.0, 0.98, 0.85), (envelope - 0.65) / 0.35);
        } else if (envelope > 0.3) {
            flameCol = mix(vec3(0.9, 0.12, 0.01), vec3(1.0, 0.55, 0.05), (envelope - 0.3) / 0.35);
        } else {
            flameCol = mix(vec3(0.05, 0.01, 0.0), vec3(0.85, 0.12, 0.01), envelope / 0.3);
        }
        col += flameCol * 2.2;
    }
    
    // High-speed rising embers
    for (float i = 0.0; i < 24.0; i++) {
        float sparkLife = fract(t * 0.55 + hash(vec2(i, 4.2)));
        vec2 sparkPos = vec2((hash(vec2(i, 8.1)) - 0.5) * 0.55, -0.4 + sparkLife * 1.35);
        sparkPos.x += sin(sparkLife * 7.0 + i) * 0.12;
        float dSpark = length(uv - sparkPos);
        col += vec3(1.0, 0.75, 0.2) * (0.002 / (dSpark + 0.002)) * (1.0 - sparkLife) * 1.4;
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}