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
// ⚡ Authentic Tron Legacy Cyberspace: Towers, Lightcycles & Neon Lightwalls
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 1.6;
    
    vec3 col = vec3(0.003, 0.006, 0.015);
    float horizon = 0.04;
    
    if (uv.y > horizon) {
        // Digital cyber sky
        col += vec3(0.0, 0.45, 0.7) * exp(-(uv.y - horizon) * 6.0) * 0.85;
        
        // Cyber towers on the horizon
        float towerGrid = abs(fract(uv.x * 8.0) - 0.5);
        float towerH = 0.12 + 0.08 * sin(floor(uv.x * 8.0) * 17.3);
        if (towerGrid < 0.38 && uv.y < horizon + towerH) {
            col = vec3(0.015, 0.025, 0.04);
            col += vec3(0.0, 0.85, 1.0) * 0.5; // Tower edge neon
        }
        
        // Glowing vector moon / data portal
        float dPortal = length(uv - vec2(0.0, 0.32));
        if (dPortal < 0.2) {
            float slat = step(0.35, fract(uv.y * 35.0));
            col += mix(vec3(0.0, 0.8, 1.0), vec3(1.0, 0.2, 0.7), uv.y - 0.2) * slat * 2.2;
        }
    } else {
        // Infinite neon perspective grid
        float z = 0.42 / (horizon - uv.y);
        vec2 p = vec2(uv.x * z, z - t * 4.5);
        
        vec2 grid = abs(fract(p * 0.8) - 0.5);
        float lineX = smoothstep(0.03, 0.0, grid.x);
        float lineZ = smoothstep(0.03, 0.0, grid.y);
        float gridLine = max(lineX, lineZ);
        
        vec3 neonCyan = vec3(0.0, 0.95, 1.0);
        col = neonCyan * gridLine * 1.6;
        
        // Lightcycles & Glowing Lightwalls
        // Lightcycle 1 (Left lane, Cyan lightwall)
        float wall1 = abs(p.x + 1.1);
        if (wall1 < 0.055 && p.y > 0.0) {
            col += vec3(0.0, 0.95, 1.0) * 4.0;
        }
        // Lightcycle 2 (Right lane, Orange lightwall)
        float wall2 = abs(p.x - 1.1);
        if (wall2 < 0.055 && p.y > -4.0) {
            col += vec3(1.0, 0.45, 0.05) * 4.0;
        }
        
        col *= exp(-z * 0.04);
    }
    
    // Horizon neon beam
    float horizGlow = exp(-abs(uv.y - horizon) * 35.0);
    col += vec3(0.0, 0.85, 1.0) * horizGlow * 1.6;
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}