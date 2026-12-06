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
// 🎨 Van Gogh Starry Night Swirling Impasto Oil Painting
// -----------------------------------------------------------------------------

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    float t = u_time * 0.25;

    // Swirling vector flow field
    vec2 p = uv * 6.0;
    for (int i = 1; i < 4; i++) {
        float fi = float(i);
        p += vec2(
            sin(p.y * 1.5 + t * 0.4 + fi) * 0.6,
            cos(p.x * 1.5 - t * 0.3 + fi) * 0.6
        );
    }

    // Heavy palette-knife brush stroke texture
    float strokeAngle = atan(p.y, p.x);
    float strokeNoise = noise(vec2(p.x * 12.0, p.y * 3.0));
    float impasto = sin(strokeNoise * 25.0) * 0.5 + 0.5;

    // Pigment palette: Cobalt blue, Ultramarine, Cadmium yellow, Titanium white
    vec3 cobalt = vec3(0.05, 0.15, 0.55);
    vec3 ultramarine = vec3(0.02, 0.08, 0.35);
    vec3 cadmiumYellow = vec3(1.0, 0.82, 0.1);
    vec3 zincWhite = vec3(0.95, 0.95, 0.9);

    float swirl = sin(length(p) * 2.5 - t * 2.0) * 0.5 + 0.5;
    vec3 paintCol = mix(ultramarine, cobalt, sin(p.x * 2.0) * 0.5 + 0.5);
    paintCol = mix(paintCol, cadmiumYellow, smoothstep(0.65, 0.85, swirl));
    paintCol = mix(paintCol, zincWhite, smoothstep(0.92, 1.0, swirl));

    // Raised 3D oil paint ridge relief catching directional light
    vec3 lDir = normalize(vec3(0.5, 0.8, 1.0));
    float relief = impasto * 0.35;
    paintCol += vec3(1.0) * pow(relief, 2.0) * 1.2;

    // Canvas woven cloth grain
    vec2 canvasGrid = fract(gl_FragCoord.xy * 0.5);
    float weave = (canvasGrid.x > 0.5 == canvasGrid.y > 0.5) ? 0.04 : -0.04;
    paintCol += weave;

    fragColor = vec4(clamp(paintCol, 0.0, 1.0), 1.0);
}