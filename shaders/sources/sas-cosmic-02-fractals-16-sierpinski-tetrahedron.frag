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
// 📐 3D Sierpinski Tetrahedron Fractal Pyramid
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float map(vec3 p, out float trap) {
    float t = u_time * 0.4;
    p.xz = rot(t) * p.xz;
    p.yz = rot(t * 0.7) * p.yz;

    float r = 1.6;
    float scale = 2.0;
    trap = 1e5;

    for (int n = 0; n < 6; n++) {
        // Tetrahedron folding planes
        if (p.x + p.y < 0.0) p.xy = -p.yx;
        if (p.x + p.z < 0.0) p.xz = -p.zx;
        if (p.y + p.z < 0.0) p.yz = -p.zy;

        p = p * scale - r * (scale - 1.0);
        trap = min(trap, length(p));
    }
    return (length(p) - 0.4) * pow(scale, -6.0);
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
    float t = u_time * 0.3;

    vec3 ro = vec3(0.0, 0.0, 3.2);
    vec3 rd = normalize(vec3(uv, -1.5));

    vec3 col = vec3(0.01, 0.015, 0.03);

    float d = 0.0;
    float maxDist = 8.0;
    float trap = 0.0;
    int steps = 0;

    for (int i = 0; i < 80; i++) {
        vec3 p = ro + rd * d;
        float s = map(p, trap);
        steps = i;
        if (s < 0.001 || d > maxDist) break;
        d += s * 0.85;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);

        float ao = clamp(1.0 - float(steps) / 65.0, 0.0, 1.0);
        float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 2.5);

        // Iridescent neon laser wireframe coloring
        vec3 laserCol = 0.5 + 0.5 * cos(6.28318 * (trap * 0.4 + u_time * 0.1 + vec3(0.0, 0.33, 0.67)));
        col = laserCol * (1.2 + 0.8 * fresnel) * ao;
        col += vec3(0.0, 1.0, 0.9) * (1.0 - ao) * (1.5 + u_bass);
    }

    // Space starfield
    float star = step(0.995, fract(sin(dot(floor(uv * 120.0), vec2(12.9898, 78.233))) * 43758.5453));
    col += vec3(0.8, 0.9, 1.0) * star * (0.4 + 0.6 * sin(u_time * 2.0));

    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.65;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}