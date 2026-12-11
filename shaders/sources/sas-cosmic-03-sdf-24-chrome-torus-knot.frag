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
// 🪞 Liquid Mercury Chrome Torus Knot Studio
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// High-precision (2,3) Torus Knot distance approximation
float sdTorusKnot(vec3 p) {
    float t = u_time * 0.4;
    p.xz = rot(t * 0.5) * p.xz;
    p.yz = rot(t * 0.3) * p.yz;

    float r = length(p.xz);
    float a = atan(p.z, p.x);
    // (p=2, q=3) curve parameters
    float theta = a * 1.5;
    float R0 = 1.35;
    float r0 = 0.55;
    vec3 curvePt = vec3(cos(a) * (R0 + r0 * cos(theta)), sin(theta) * 0.65, sin(a) * (R0 + r0 * cos(theta)));
    
    // Tube radius with audio pulse
    float tubeR = 0.22 + 0.05 * sin(a * 6.0 + u_time * 3.0) + u_bass * 0.04;
    return length(p - curvePt) - tubeR;
}

float map(vec3 p) {
    float knot = sdTorusKnot(p);
    float floorPlane = p.y + 1.4;
    return min(knot, floorPlane);
}

vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.002, 0.0);
    return normalize(vec3(
        map(p + e.xyy) - map(p - e.xyy),
        map(p + e.yxy) - map(p - e.yxy),
        map(p + e.yyx) - map(p - e.yyx)
    ));
}

// Studio HDRI Environment Reflection Map
vec3 envMap(vec3 rd) {
    vec3 col = mix(vec3(0.02, 0.03, 0.07), vec3(0.08, 0.06, 0.12), rd.y * 0.5 + 0.5);
    // Softbox 1: Warm Golden Key Light
    float sb1 = pow(max(dot(rd, normalize(vec3(1.0, 1.2, 0.8))), 0.0), 16.0);
    col += vec3(1.0, 0.88, 0.65) * sb1 * 3.0;
    // Softbox 2: Electric Cyan Rim Light
    float sb2 = pow(max(dot(rd, normalize(vec3(-1.2, 0.8, -0.6))), 0.0), 20.0);
    col += vec3(0.2, 0.85, 1.0) * sb2 * 2.5;
    // Softbox 3: Hot Magenta Overhead Strip
    float sb3 = pow(max(dot(rd, normalize(vec3(0.0, 1.5, -1.0))), 0.0), 24.0);
    col += vec3(1.0, 0.15, 0.7) * sb3 * 2.0;
    return col;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.3;

    // Elegant rotating camera
    vec3 ro = vec3(cos(t) * 3.8, 1.5 + sin(t * 0.7) * 0.4, sin(t) * 3.8);
    vec3 ta = vec3(0.0, 0.0, 0.0);

    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.6 * ww);

    vec3 col = envMap(rd);

    float d = 0.0;
    float maxDist = 15.0;
    for (int i = 0; i < 90; i++) {
        vec3 p = ro + rd * d;
        float s = map(p);
        if (s < 0.002 || d > maxDist) break;
        d += s * 0.82;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);

        // Floor Plane
        if (p.y < -1.39) {
            vec2 grid = fract(p.xz * 1.5) - 0.5;
            float gridLine = smoothstep(0.03, 0.0, min(abs(grid.x), abs(grid.y)));
            col = vec3(0.02, 0.02, 0.03) + vec3(0.1, 0.15, 0.25) * gridLine;

            // Soft contact shadow under knot
            float shadowDist = length(p.xz);
            float contactShadow = smoothstep(0.0, 2.0, shadowDist);
            col *= (0.3 + 0.7 * contactShadow);

            // Mirror reflection of chrome knot on polished floor
            vec3 refR = reflect(rd, n);
            col += envMap(refR) * 0.35;
        }
        // Chrome Torus Knot
        else {
            vec3 refR = reflect(rd, n);
            float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 2.0);

            // Iridescent chromatic dispersion across mercury surface
            vec3 reflCol = envMap(refR);
            vec3 dispersion = vec3(
                envMap(reflect(rd, n + vec3(0.02, 0.0, 0.0))).r,
                reflCol.g,
                envMap(reflect(rd, n - vec3(0.02, 0.0, 0.0))).b
            );

            col = dispersion * (0.8 + 0.4 * fresnel);
            // Sharp specular hotspot
            col += vec3(1.0) * pow(max(dot(refR, normalize(vec3(1.0, 1.5, 0.5))), 0.0), 64.0);
        }
    }

    // Vignette
    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.65;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}