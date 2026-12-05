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
// 🌀 3D Power-8 Mandelbulb with Orbit-Trap Coloration
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float map(vec3 p, out float trap) {
    vec3 w = p;
    float m = dot(w, w);
    float dz = 1.0;
    trap = 1e5;

    float power = 8.0 + sin(u_time * 0.3) * 0.5;

    for (int i = 0; i < 6; i++) {
        dz = power * pow(sqrt(m), power - 1.0) * dz + 1.0;

        float r = length(w);
        float b = power * acos(clamp(w.y / r, -1.0, 1.0));
        float a = power * atan(w.x, w.z);

        w = p + pow(r, power) * vec3(sin(b) * sin(a), cos(b), sin(b) * cos(a));
        trap = min(trap, length(w.xz));

        m = dot(w, w);
        if (m > 4.0) break;
    }
    return 0.25 * log(m) * sqrt(m) / dz;
}

vec3 calcNormal(vec3 p) {
    float dummy;
    vec2 e = vec2(0.002, 0.0);
    return normalize(vec3(
        map(p + e.xyy, dummy) - map(p - e.xyy, dummy),
        map(p + e.yxy, dummy) - map(p - e.yxy, dummy),
        map(p + e.yyx, dummy) - map(p - e.yyx, dummy)
    ));
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.25;

    // Orbiting cinematic camera
    vec3 ro = vec3(sin(t) * 2.6, 0.8 + sin(t * 0.7) * 0.4, cos(t) * 2.6);
    vec3 ta = vec3(0.0, 0.0, 0.0);

    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.5 * ww);

    vec3 col = vec3(0.015, 0.012, 0.025);

    float d = 0.0;
    float maxDist = 8.0;
    float trap = 0.0;
    int steps = 0;

    for (int i = 0; i < 90; i++) {
        vec3 p = ro + rd * d;
        float s = map(p, trap);
        steps = i;
        if (s < 0.001 || d > maxDist) break;
        d += s * 0.8;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);

        vec3 lDir = normalize(vec3(1.0, 1.2, 0.8));
        float diff = max(dot(n, lDir), 0.0);
        float ao = clamp(1.0 - float(steps) / 75.0, 0.0, 1.0);
        float rim = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);

        // Metallic bronze/copper/gold orbit-trap gradient
        vec3 bulbColor = 0.5 + 0.5 * cos(6.28318 * (trap * 0.8 + vec3(0.05, 0.25, 0.55)));
        bulbColor = mix(bulbColor, vec3(1.0, 0.7, 0.3), 0.5);

        col = bulbColor * (diff * 0.85 + 0.25) * ao;
        col += vec3(0.4, 0.8, 1.0) * rim * ao * 0.8; // Cyan rim glint
        col += vec3(1.0) * pow(max(dot(reflect(rd, n), lDir), 0.0), 24.0) * ao;
    }

    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.6;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}