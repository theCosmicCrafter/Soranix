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
// 🎛️ TouchDesigner Retrofuturistic Cyber Spectrogram Waterfall (TD-209)
// -----------------------------------------------------------------------------

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 1.2;
    
    vec3 col = vec3(0.005, 0.008, 0.016);
    
    // 3D Perspective ground plane waterfall
    if (uv.y < 0.15) {
        float z = 0.5 / (0.16 - uv.y);
        vec2 p = vec2(uv.x * z, z - t * 2.5);
        
        // Frequency spectrogram ridges
        float freqBands = sin(p.x * 6.0) * cos(p.y * 1.2);
        float spectrum = pow(max(0.0, freqBands), 3.0);
        
        // Glowing wireframe contour lines
        float wireX = abs(fract(p.x * 2.0) - 0.5);
        float wireZ = abs(fract(p.y * 0.8) - 0.5);
        float grid = smoothstep(0.04, 0.0, min(wireX, wireZ));
        
        vec3 terrainCol = mix(vec3(0.6, 0.05, 0.8), vec3(0.0, 0.95, 1.0), spectrum);
        col = terrainCol * (spectrum * 2.2 + 0.2);
        col += vec3(0.2, 0.9, 1.0) * grid * 1.4;
        
        // Fog fade at horizon
        col *= exp(-z * 0.08);
    } else {
        // Synthwave neon sun on horizon
        float dSun = length(uv - vec2(0.0, 0.2));
        if (dSun < 0.22) {
            float slat = step(0.35, fract(uv.y * 30.0));
            col += mix(vec3(1.0, 0.1, 0.5), vec3(1.0, 0.8, 0.1), (uv.y - 0.2) / 0.22) * slat * 2.0;
        }
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}