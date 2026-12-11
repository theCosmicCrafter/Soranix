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
// 🤖 Neo-Tokyo Holographic Cyber-Android Maiden
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float sdSphere(vec3 p, float r) { return length(p) - r; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h) - r;
}

float smin(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
}

float map(vec3 p) {
    float t = u_time * 0.8;
    // Breathing & idle pose
    p.y -= sin(t * 1.2) * 0.04;
    p.xz = rot(sin(t * 0.4) * 0.25) * p.xz;

    // Head
    vec3 headPos = p - vec3(0.0, 1.75, 0.0);
    float head = sdSphere(headPos, 0.32);
    // Jaw taper
    float jaw = sdSphere(headPos - vec3(0.0, -0.15, 0.08), 0.22);
    head = smin(head, jaw, 0.15);

    // Neck
    float neck = sdCapsule(p, vec3(0.0, 1.35, -0.02), vec3(0.0, 1.6, 0.0), 0.11);

    // Torso / Chest / Ribcage
    float chest = sdSphere(p - vec3(0.0, 1.15, 0.0), 0.34);
    float waist = sdSphere(p - vec3(0.0, 0.75, -0.02), 0.26);
    float hips = sdSphere(p - vec3(0.0, 0.42, 0.0), 0.35);
    float torso = smin(smin(chest, waist, 0.2), hips, 0.2);

    // Shoulders & Arms
    float armL = sdCapsule(p, vec3(-0.42, 1.25, 0.0), vec3(-0.55, 0.5, 0.1), 0.09);
    float armR = sdCapsule(p, vec3(0.42, 1.25, 0.0), vec3(0.55, 0.5, 0.1), 0.09);

    // Legs
    float legL = sdCapsule(p, vec3(-0.2, 0.35, 0.0), vec3(-0.24, -0.8, -0.05), 0.13);
    float legR = sdCapsule(p, vec3(0.2, 0.35, 0.0), vec3(0.24, -0.8, -0.05), 0.13);

    float body = smin(smin(smin(smin(head, neck, 0.12), torso, 0.18), min(armL, armR), 0.12), min(legL, legR), 0.15);

    // Holographic HUD halo rings orbiting figure
    vec3 hp = p - vec3(0.0, 1.1, 0.0);
    hp.xz = rot(t * 1.5) * hp.xz;
    float ring1 = length(vec2(length(hp.xz) - 0.95, hp.y)) - 0.02;
    hp.yz = rot(t * 1.1) * hp.yz;
    float ring2 = length(vec2(length(hp.xy) - 1.15, hp.z)) - 0.015;

    return min(body, min(ring1, ring2));
}

vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.002, 0.0);
    return normalize(vec3(
        map(p + e.xyy) - map(p - e.xyy),
        map(p + e.yxy) - map(p - e.yxy),
        map(p + e.yyx) - map(p - e.yyx)
    ));
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.6;

    // Centered cinematic camera focusing on the cyber-figure
    vec3 ro = vec3(sin(t * 0.5) * 2.8, 1.2 + sin(t * 0.3) * 0.2, cos(t * 0.5) * 2.8);
    vec3 ta = vec3(0.0, 0.9, 0.0);

    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.6 * ww);

    // Cyber lab / digital chamber backdrop
    vec3 col = vec3(0.01, 0.015, 0.035);
    col += vec3(0.0, 0.2, 0.35) * (1.0 - length(uv) * 0.9);

    float d = 0.0;
    float maxDist = 10.0;
    for (int i = 0; i < 75; i++) {
        vec3 p = ro + rd * d;
        float s = map(p);
        if (s < 0.002 || d > maxDist) break;
        d += s * 0.85;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);

        // Holographic Glass + Cybernetic Circuitry
        float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 2.5);
        
        // Internal glowing neural circuits (sine grid projected on body)
        float circuit = step(0.85, sin(p.y * 35.0 + t * 4.0) * sin(p.x * 25.0) * sin(p.z * 25.0));
        vec3 circColor = mix(vec3(0.0, 1.0, 0.9), vec3(1.0, 0.1, 0.6), sin(p.y * 3.0 + t) * 0.5 + 0.5);

        // Holographic skin illumination
        vec3 skinCol = vec3(0.05, 0.12, 0.25);
        skinCol += vec3(0.0, 0.8, 1.0) * fresnel * 1.8; // Cyan rim glow
        skinCol += vec3(0.9, 0.1, 0.7) * pow(fresnel, 4.0) * 2.0; // Magenta edge
        skinCol += circColor * circuit * 2.5 * (1.0 + u_bass * 0.8);

        // Digital scanlines slicing through the hologram
        float scanline = sin(p.y * 60.0 - t * 8.0) * 0.5 + 0.5;
        skinCol *= (0.7 + 0.4 * scanline);

        col = skinCol;
    }

    // Floating digital data particles around figure
    vec2 pGrid = fract(uv * 18.0) - 0.5;
    float pDot = smoothstep(0.08, 0.0, length(pGrid));
    float pRnd = fract(sin(dot(floor(uv * 18.0), vec2(12.9898, 78.233))) * 43758.5453);
    if (pRnd > 0.88) {
        col += vec3(0.0, 0.9, 1.0) * pDot * (0.4 + 0.6 * sin(u_time * 4.0 + pRnd * 20.0));
    }

    // Vignette
    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.7;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}