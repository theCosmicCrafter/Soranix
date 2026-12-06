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
// 🏛️ Infinite Golden Menger Sponge Fractal Architecture
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float sdBox(vec3 p, vec3 b) {
    vec3 d = abs(p) - b;
    return min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0));
}

float map(vec3 p) {
    p.z += u_time * 0.8;
    p.xy = rot(sin(u_time * 0.15) * 0.3) * p.xy;

    // Infinite space repetition
    p = mod(p + 2.0, 4.0) - 2.0;

    float d = sdBox(p, vec3(1.0));
    float s = 1.0;

    // 4 Iterations of recursive Menger cross subtractions
    for (int m = 0; m < 4; m++) {
        vec3 a = mod(p * s, 2.0) - 1.0;
        s *= 3.0;
        vec3 r = abs(1.0 - 3.0 * abs(a));
        float da = max(r.x, r.y);
        float db = max(r.y, r.z);
        float dc = max(r.z, r.x);
        float c = (min(da, min(db, dc)) - 1.0) / s;
        d = max(d, c);
    }
    return d;
}

vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.001, 0.0);
    return normalize(vec3(
        map(p + e.xyy) - map(p - e.xyy),
        map(p + e.yxy) - map(p - e.yxy),
        map(p + e.yyx) - map(p - e.yyx)
    ));
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.4;

    vec3 ro = vec3(0.0, 0.0, -1.8);
    vec3 ta = vec3(sin(t * 0.5) * 0.2, cos(t * 0.4) * 0.2, 2.0);

    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.3 * ww);

    vec3 col = vec3(0.02, 0.015, 0.01);

    float d = 0.0;
    float maxDist = 20.0;
    int steps = 0;

    for (int i = 0; i < 90; i++) {
        vec3 p = ro + rd * d;
        float s = map(p);
        steps = i;
        if (s < 0.001 || d > maxDist) break;
        d += s * 0.8;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);

        // Rich metallic gold patina
        vec3 lDir = normalize(vec3(0.8, 1.2, -0.6));
        float diff = max(dot(n, lDir), 0.0);
        float ao = clamp(1.0 - float(steps) / 70.0, 0.0, 1.0);
        float spec = pow(max(dot(reflect(rd, n), lDir), 0.0), 32.0);

        vec3 gold = vec3(1.0, 0.82, 0.35);
        vec3 copper = vec3(0.9, 0.45, 0.2);

        col = mix(copper, gold, diff) * (diff * 0.8 + 0.2) * ao;
        col += vec3(1.0, 0.95, 0.8) * spec * ao * 1.5;

        // Glowing internal cyan core laser light
        col += vec3(0.0, 0.9, 1.0) * pow(1.0 - ao, 2.5) * (1.2 + u_bass * 0.8);
    }

    // Vignette
    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.65;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}