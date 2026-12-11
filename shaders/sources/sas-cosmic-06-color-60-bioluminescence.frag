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
// 🪼 Abyssal Bioluminescent Comb Jellies: Organic Bell & Ctenophore Iridescence
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.7;
    
    vec3 col = vec3(0.002, 0.008, 0.022);
    
    // Marine snow / glowing plankton spores
    for (float i = 0.0; i < 35.0; i++) {
        float snowLife = fract(t * 0.12 + hash(vec2(i, 3.2)));
        vec2 snowPos = hash(vec2(i, 8.4)) * vec2(2.4, 1.8) - vec2(1.2, 0.9);
        snowPos.y -= snowLife * 0.35;
        snowPos.x += sin(snowLife * 6.28 + i) * 0.03;
        float dSnow = length(uv - snowPos);
        col += vec3(0.08, 0.85, 0.7) * (0.0012 / (dSnow + 0.002)) * (0.6 + 0.4 * sin(t * 3.0 + i));
    }
    
    // Fluid floating center
    vec2 center = vec2(sin(t * 0.35) * 0.12, cos(t * 0.28) * 0.08 + 0.08);
    vec2 p = uv - center;
    
    // Fluid pulse contraction
    float pulse = sin(t * 2.2) * 0.08;
    p.x /= (1.0 + pulse);
    p.y /= (1.0 - pulse);
    
    // Translucent bell dome
    float dome = p.x * p.x * 3.2 + (p.y + 0.1) * (p.y + 0.1) * 2.2;
    float bellR = length(p);
    
    // Ruffled organic bell margin
    float ruffle = sin(atan(p.y, p.x) * 16.0) * 0.02;
    
    if (dome < 0.24 && p.y > -0.25 + ruffle) {
        // Soft translucent bell glow
        float membrane = smoothstep(0.24, 0.18, dome) * smoothstep(-0.25 + ruffle, -0.15, p.y);
        col += vec3(0.04, 0.45, 0.75) * membrane * 1.5;
        
        // Internal glowing bioluminescent organ
        float core = exp(-length(p - vec2(0.0, -0.02)) * 15.0);
        col += vec3(0.1, 0.95, 0.85) * core * 3.2;
        
        // 8 Ctenophore comb rows running with iridescent diffraction waves
        float angle = atan(p.y, p.x);
        float combSymmetry = abs(sin(angle * 4.0));
        if (combSymmetry < 0.18) {
            float ciliaWave = fract(bellR * 6.0 - t * 1.8);
            vec3 rainbow = 0.5 + 0.5 * cos(6.28 * (ciliaWave + vec3(0.0, 0.33, 0.67)));
            col += rainbow * (1.0 - combSymmetry / 0.18) * 2.8;
        }
    }
    
    // Trailing fluid bioluminescent tentacles
    for (float i = 0.0; i < 6.0; i++) {
        float fi = i - 2.5;
        float xOrigin = center.x + fi * 0.045;
        float yOrigin = center.y - 0.2;
        
        float tY = uv.y - yOrigin;
        if (tY < 0.0 && tY > -0.85) {
            float wave = sin(tY * 7.5 - t * 2.5 + i) * (0.025 + abs(tY) * 0.09);
            float dTentacle = abs(uv.x - (xOrigin + wave));
            float tentacle = exp(-dTentacle * 240.0) * (1.0 - abs(tY) / 0.85);
            col += vec3(0.0, 0.95, 0.82) * tentacle * 1.5;
        }
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}