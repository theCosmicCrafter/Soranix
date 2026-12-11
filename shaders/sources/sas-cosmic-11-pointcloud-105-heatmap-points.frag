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

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.6;
    
    // Sensor dot matrix grid
    vec2 gridUV = uv * 32.0;
    vec2 cellId = floor(gridUV);
    vec2 cellUV = fract(gridUV) - 0.5;
    
    // Thermal heat source simulation (multiple moving heat signatures)
    vec2 centerUV = cellId / 32.0;
    
    vec2 h1 = vec2(sin(t * 0.8) * 0.25, cos(t * 0.6) * 0.2);
    vec2 h2 = vec2(cos(t * 1.1) * 0.3, sin(t * 0.9) * 0.25);
    vec2 h3 = vec2(sin(t * 0.5 + 2.0) * 0.2, cos(t * 0.7 + 1.0) * 0.3);
    
    float heat = 0.0;
    heat += 0.45 / (length(centerUV - h1) * 5.0 + 0.3);
    heat += 0.40 / (length(centerUV - h2) * 6.0 + 0.3);
    heat += 0.35 / (length(centerUV - h3) * 5.5 + 0.3);
    heat += sin(centerUV.x * 4.0 + centerUV.y * 4.0 + t) * 0.08;
    heat *= (0.8 + 0.4 * u_bass);
    heat = clamp(heat, 0.0, 1.2);
    
    // Point sensor shape (square with rounded core)
    float d = length(cellUV);
    float point = smoothstep(0.42, 0.1, d);
    
    // FLIR / Ironbow Thermal Heatmap Palette
    vec3 thermalCol;
    if (heat < 0.25) {
        thermalCol = mix(vec3(0.01, 0.02, 0.15), vec3(0.35, 0.05, 0.5), heat / 0.25);
    } else if (heat < 0.55) {
        thermalCol = mix(vec3(0.35, 0.05, 0.5), vec3(0.9, 0.1, 0.15), (heat - 0.25) / 0.3);
    } else if (heat < 0.85) {
        thermalCol = mix(vec3(0.9, 0.1, 0.15), vec3(1.0, 0.85, 0.1), (heat - 0.55) / 0.3);
    } else {
        thermalCol = mix(vec3(1.0, 0.85, 0.1), vec3(1.0, 1.0, 1.0), (heat - 0.85) / 0.35);
    }
    
    // Sensor dot readout
    vec3 col = thermalCol * point * 1.2;
    col += vec3(0.02, 0.03, 0.05) * (1.0 - point); // Matrix background mesh
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}