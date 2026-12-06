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
// 🏛️ Gallery Architectural Studio with Raymarched Penumbra Soft Shadows
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float sdBox(vec3 p, vec3 b) {
    vec3 d = abs(p) - b;
    return min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0));
}
float sdSphere(vec3 p, float r) { return length(p) - r; }
float sdTorus(vec3 p, vec2 t) {
    vec2 q = vec2(length(p.xz) - t.x, p.y);
    return length(q) - t.y;
}

float map(vec3 p) {
    // Gallery Floor and Back Wall
    float floorP = p.y + 1.0;
    float backWall = p.z - 3.5;
    float room = min(floorP, -backWall);

    // Bauhaus Floating Sculpture
    float t = u_time * 0.5;
    
    // Central Pedestal Box
    vec3 bp = p - vec3(0.0, -0.6, 0.0);
    float ped = sdBox(bp, vec3(0.7, 0.4, 0.7));

    // Floating Glossy Sphere
    vec3 sp = p - vec3(-0.6, 0.4 + sin(t) * 0.15, 0.2);
    float sphere = sdSphere(sp, 0.45);

    // Rotating Torus
    vec3 tp = p - vec3(0.6, 0.5 + cos(t * 0.8) * 0.15, -0.1);
    tp.xy = rot(t * 0.8) * tp.xy;
    tp.yz = rot(t * 0.6) * tp.yz;
    float torus = sdTorus(tp, vec2(0.4, 0.12));

    return min(room, min(ped, min(sphere, torus)));
}

vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.002, 0.0);
    return normalize(vec3(
        map(p + e.xyy) - map(p - e.xyy),
        map(p + e.yxy) - map(p - e.yxy),
        map(p + e.yyx) - map(p - e.yyx)
    ));
}

// Raymarched Soft Penumbra Shadows
float softShadow(vec3 ro, vec3 rd, float mint, float maxt, float k) {
    float res = 1.0;
    float t = mint;
    for (int i = 0; i < 40; i++) {
        float h = map(ro + rd * t);
        if (h < 0.001) return 0.0;
        res = min(res, k * h / t);
        t += clamp(h, 0.02, 0.25);
        if (t > maxt) break;
    }
    return clamp(res, 0.0, 1.0);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.2;

    vec3 ro = vec3(cos(t) * 3.2, 1.2, sin(t) * 3.2);
    vec3 ta = vec3(0.0, 0.2, 0.0);

    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.6 * ww);

    vec3 col = vec3(0.95, 0.94, 0.92); // Warm gallery plaster

    float d = 0.0;
    float maxDist = 20.0;
    for (int i = 0; i < 80; i++) {
        vec3 p = ro + rd * d;
        float s = map(p);
        if (s < 0.002 || d > maxDist) break;
        d += s;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);

        // Warm directional sunlight
        vec3 lightPos = vec3(3.0, 4.5, -2.5);
        vec3 lDir = normalize(lightPos - p);
        float diff = max(dot(n, lDir), 0.0);

        // Soft penumbra shadow tracing
        float shadow = softShadow(p + n * 0.01, lDir, 0.02, 6.0, 16.0);

        // Sky ambient bounce
        float skyBounce = max(dot(n, vec3(0.0, 1.0, 0.0)), 0.0);
        vec3 ambColor = vec3(0.7, 0.8, 0.95) * 0.35; // Cool blue sky ambient

        // Material albedo
        vec3 albedo;
        if (p.y < -0.99) {
            albedo = vec3(0.88, 0.86, 0.82); // Warm oak/limestone floor
        } else if (p.x < -0.2 && p.y > 0.0) {
            albedo = vec3(0.95, 0.25, 0.3); // Yves Klein coral red sculpture
        } else if (p.x > 0.2 && p.y > 0.0) {
            albedo = vec3(0.2, 0.55, 0.9); // Electric ultramarine torus
        } else {
            albedo = vec3(0.92, 0.90, 0.88); // Pedestal white
        }

        vec3 sunColor = vec3(1.0, 0.92, 0.8) * 1.5;
        col = albedo * (sunColor * diff * shadow + ambColor * skyBounce + vec3(0.05));

        // Specular highlight on glossy sphere
        if (p.x < -0.2 && p.y > 0.0) {
            float spec = pow(max(dot(reflect(-lDir, n), -rd), 0.0), 32.0);
            col += vec3(1.0) * spec * shadow * 0.8;
        }
    }

    // Vignette
    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.45;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}