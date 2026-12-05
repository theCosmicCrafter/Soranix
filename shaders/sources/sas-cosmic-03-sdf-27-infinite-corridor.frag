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

uniform float u_bpm;



uniform float u_intensity;
uniform float u_seed;
uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform vec3 u_colorC;

vec2 centered() {
    return (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
}

float hash(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec3(1.0, 0.0, 0.0));
    float c = hash(i + vec3(0.0, 1.0, 0.0));
    float d = hash(i + vec3(1.0, 1.0, 0.0));
    float e = hash(i + vec3(0.0, 0.0, 1.0));
    float f1 = hash(i + vec3(1.0, 0.0, 1.0));
    float g = hash(i + vec3(0.0, 1.0, 1.0));
    float h = hash(i + vec3(1.0, 1.0, 1.0));
    return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y),
               mix(mix(e, f1, f.x), mix(g, h, f.x), f.y), f.z);
}

float fbm(vec3 p, int oct) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < oct; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
    }
    return v;
}

mat2 rot(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
}

float sdBox(vec3 p, vec3 b) {
    vec3 d = abs(p) - b;
    return length(max(d, 0.0)) + min(max(d.x, max(d.y, d.z)), 0.0);
}

// Infinite corridor with repeating segments
float scene(vec3 p) {
    float t = u_time * 0.3;
    float z = mod(p.z + t * 3.0, 6.0) - 3.0;
    vec3 q = vec3(p.x, p.y, z);

    // Main tunnel shape: hollow box
    float room = sdBox(q, vec3(1.6, 1.2, 3.0));
    float inner = sdBox(q, vec3(1.4, 1.0, 3.05));
    float walls = max(room, -inner);

    // Vertical dividers / pillars every segment
    float pillar = sdBox(q - vec3(0.0, 0.0, 0.0), vec3(0.15, 1.05, 0.15));
    walls = min(walls, pillar);

    // Floor grid grooves
    float grid = max(abs(mod(p.x + t, 0.4)) - 0.02, abs(mod(p.z + t * 3.0, 0.6)) - 0.02);
    float floorY = p.y + 1.0;
    float floorDetail = sdBox(vec3(p.x, floorY + 0.02, p.z), vec3(1.5, 0.01, 3.0)) + grid * 0.02;

    return min(walls, floorDetail);
}

vec3 normal(vec3 p) {
    vec2 e = vec2(0.001, 0.0);
    return normalize(vec3(
        scene(p + e.xyy) - scene(p - e.xyy),
        scene(p + e.yxy) - scene(p - e.yxy),
        scene(p + e.yyx) - scene(p - e.yyx)));
}

vec3 palette(float t) {
    return u_colorA + u_colorB * cos(6.28318 * (vec3(1.0, 1.0, 1.0) * t + vec3(0.0, 0.33, 0.67)));
}

void main() {
    vec2 uv = centered();
    float t = u_time * 0.3;

    // Camera moving forward through the corridor
    vec3 ro = vec3(0.0, 0.0, t * 3.0);
    vec3 lookAt = ro + vec3(0.0, 0.0, 1.0);
    vec3 ww = normalize(lookAt - ro);
    vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
    vec3 vv = cross(uu, ww);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.5 * ww);

    // Add subtle camera sway from audio
    rd.xy += vec2(u_bass * 0.02, u_treble * 0.02) * rot(t * 0.5);

    float d = 0.0;
    float hit = 0.0;
    for (int i = 0; i < 96; i++) {
        vec3 p = ro + rd * d;
        float s = scene(p);
        if (s < 0.002) {
            hit = 1.0;
            break;
        }
        if (d > 40.0) break;
        d += max(s, 0.01);
    }

    vec3 col = vec3(0.02, 0.02, 0.03);

    if (hit > 0.5) {
        vec3 p = ro + rd * d;
        vec3 n = normal(p);

        // Light from the front (end of corridor) + ceiling strips
        vec3 lightDir = normalize(vec3(0.0, 0.5, 1.0));
        float diff = max(dot(n, lightDir), 0.0);
        float ao = 1.0 - smoothstep(0.0, 8.0, d) * 0.7;

        // Wall grime / texture
        float grime = fbm(p * 2.0, 3) * 0.5 + 0.5;

        // Color based on position and audio
        float paletteT = p.z * 0.05 + t * 0.1 + u_bass * 0.2;
        vec3 base = palette(paletteT) * (0.5 + 0.5 * diff);
        vec3 neon = u_colorC * (0.2 + 0.8 * u_mid) * max(0.0, -n.y);

        col = base * grime * ao + neon * exp(-d * 0.08);
        col += vec3(0.05) * pow(diff, 4.0);
    }

    // Fog / depth
    float fog = 1.0 - exp(-d * 0.045);
    col = mix(col, vec3(0.01, 0.01, 0.015), fog);

    // Vignette
    float vignette = 1.0 - dot(uv, uv) * 0.35;
    col *= vignette;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}