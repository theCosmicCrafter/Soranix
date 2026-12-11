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

// -----------------------------------------------------------------------------
// 🧊 3D Isometric Voxel Waveform Grid
// -----------------------------------------------------------------------------

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 1.2;

    // Isometric 30-degree rotation projection
    vec2 iso = vec2(uv.x * 1.732 - uv.y, uv.x * 1.732 + uv.y) * 8.0;
    iso.x += t * 1.5;
    iso.y += t * 1.5;

    vec2 cellId = floor(iso);
    vec2 cellUV = fract(iso) - 0.5;

    // Sinusoidal stepped voxel pillar elevation
    float wave = sin(cellId.x * 0.35 + t) * cos(cellId.y * 0.35 + t) * 0.5 + 0.5;
    wave += sin(length(cellId) * 0.25 - t * 2.0) * 0.35;
    wave = clamp(wave, 0.0, 1.0);

    // Cube faces: Top, Left, Right
    float dTop = max(abs(cellUV.x), abs(cellUV.y));
    float edge = smoothstep(0.48, 0.44, dTop);

    // Neon cyber-gradient palette (emerald -> cyan -> electric purple)
    vec3 colTop = mix(vec3(0.0, 0.9, 0.7), vec3(0.6, 0.1, 1.0), wave);
    vec3 colLeft = colTop * 0.65;
    vec3 colRight = colTop * 0.45;

    vec3 col = colTop * edge;
    // Glowing neon wireframe borders
    float border = smoothstep(0.45, 0.49, dTop);
    col += vec3(0.0, 1.0, 0.9) * border * 2.0 * (1.0 + u_bass * 0.6);

    // Deep grid background
    col += vec3(0.015, 0.01, 0.03) * (1.0 - edge);

    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.6;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}