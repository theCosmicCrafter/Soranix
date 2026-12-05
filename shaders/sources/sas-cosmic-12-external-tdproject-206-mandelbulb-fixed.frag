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
// 🎛️ TouchDesigner Generative Plexus & Constellation (TD-206)
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash(float n) { return fract(sin(n) * 43758.5453123); }

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.25;
    
    vec3 col = vec3(0.005, 0.008, 0.018);
    
    // 3D-like floating constellation nodes
    vec2 nodes[20];
    for (int i = 0; i < 20; i++) {
        float fi = float(i);
        float a = t * (0.3 + hash(fi) * 0.4) + fi * 1.5;
        float r = 0.3 + hash(fi + 11.2) * 0.65;
        nodes[i] = vec2(cos(a) * r, sin(a) * r * 0.7);
    }
    
    // Draw proximity connector laser lines
    for (int i = 0; i < 20; i++) {
        for (int j = i + 1; j < 20; j++) {
            vec2 a = nodes[i];
            vec2 b = nodes[j];
            float dist = length(b - a);
            if (dist < 0.42) {
                // Distance to line segment
                vec2 pa = uv - a, ba = b - a;
                float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
                float dLine = length(pa - ba * h);
                float lineAlpha = exp(-dLine * 180.0) * (1.0 - dist / 0.42);
                col += vec3(0.1, 0.75, 1.0) * lineAlpha * 1.2;
            }
        }
    }
    
    // Draw glowing vertex nodes
    for (int i = 0; i < 20; i++) {
        float dNode = length(uv - nodes[i]);
        col += vec3(0.9, 0.95, 1.0) * (0.003 / (dNode + 0.003)) * 1.4;
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}