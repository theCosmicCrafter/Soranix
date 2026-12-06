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
// 🎛️ TouchDesigner Vector Audio Oscilloscope & Sacred Mandala (TD-204)
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.8;
    
    vec3 col = vec3(0.005, 0.01, 0.015);
    
    // 12-fold symmetry sacred mandala
    float dMin = 100.0;
    for (float i = 0.0; i < 12.0; i++) {
        float angle = i * 3.14159 / 6.0;
        vec2 p = rot(angle) * uv;
        
        // Lissajous audio-harmonic curve
        float freq1 = 3.0 + u_bass * 2.0;
        float freq2 = 5.0 + u_treble * 3.0;
        float harmonic = sin(p.x * freq1 + t) * cos(p.y * freq2 - t * 1.5) * 0.25;
        
        float d = abs(p.y - harmonic);
        dMin = min(dMin, d);
    }
    
    // Phosphor green/cyan laser bloom with beam persistence
    float beam = 0.003 / (dMin + 0.002);
    vec3 laserCol = mix(vec3(0.05, 1.0, 0.4), vec3(0.1, 0.85, 1.0), length(uv) * 1.8);
    col += laserCol * beam * 1.5;
    
    // Central oscilloscope grid reticle
    vec2 grid = abs(fract(uv * 10.0) - 0.5);
    float reticle = smoothstep(0.48, 0.5, max(grid.x, grid.y)) * 0.06;
    col += vec3(0.1, 0.4, 0.3) * reticle;
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}