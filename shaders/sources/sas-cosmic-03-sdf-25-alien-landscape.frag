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
// 🪐 Alien Exoplanet Vista with Double Moons & Bioluminescent Spires
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.05 + vec2(1.3, 1.7);
        a *= 0.5;
    }
    return v;
}

float map(vec3 p) {
    // Undulating extraterrestrial terrain with sharp ridged canyons
    float h = fbm(p.xz * 0.15) * 2.2;
    h += pow(fbm(p.xz * 0.4), 2.0) * 1.1;

    // Bioluminescent crystal monolith spires
    vec2 spireGrid = fract(p.xz * 0.25) - 0.5;
    float spireH = hash(floor(p.xz * 0.25)) * 3.5;
    float spire = length(spireGrid) - (0.15 + (3.5 - p.y) * 0.08);
    spire = max(spire, p.y - spireH);

    float ground = p.y - h;
    return min(ground, spire);
}

vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.005, 0.0);
    return normalize(vec3(
        map(p + e.xyy) - map(p - e.xyy),
        map(p + e.yxy) - map(p - e.yxy),
        map(p + e.yyx) - map(p - e.yyx)
    ));
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.12;

    // Gliding over alien terrain
    vec3 ro = vec3(sin(t * 0.8) * 4.0, 3.2 + sin(t * 0.5) * 0.4, t * 10.0);
    vec3 ta = ro + vec3(sin(t * 0.4) * 2.0, -0.4, 8.0);

    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.4 * ww);

    // Deep cosmic twilight sky with purple nebula dust
    float skyY = clamp(rd.y * 1.5 + 0.2, 0.0, 1.0);
    vec3 col = mix(vec3(0.03, 0.01, 0.07), vec3(0.12, 0.03, 0.22), skyY);

    // Giant ringed gas giant moon in sky
    vec3 moon1 = normalize(vec3(0.6, 0.75, 1.2));
    float dMoon1 = dot(rd, moon1);
    if (dMoon1 > 0.96) {
        float r = (dMoon1 - 0.96) / 0.04;
        vec3 moonCol = mix(vec3(0.3, 0.8, 1.0), vec3(0.9, 0.4, 1.0), r);
        // Planetary cloud bands
        moonCol *= (0.8 + 0.2 * sin(rd.y * 180.0));
        col += moonCol * 2.2;
    }
    // Moon rings
    float ringD = abs(dot(rd, normalize(vec3(0.6, 0.5, 1.2))) - 0.975);
    if (ringD < 0.006 && dMoon1 > 0.93) {
        col += vec3(0.8, 0.85, 1.0) * (1.0 - ringD / 0.006) * 1.5;
    }

    // Second smaller emerald moon
    vec3 moon2 = normalize(vec3(-0.9, 0.45, 0.8));
    float dMoon2 = dot(rd, moon2);
    if (dMoon2 > 0.992) {
        col += vec3(0.2, 1.0, 0.7) * 3.0;
    }

    // Raymarching terrain
    float d = 0.0;
    float maxDist = 45.0;
    for (int i = 0; i < 85; i++) {
        vec3 p = ro + rd * d;
        float s = map(p);
        if (s < 0.003 || d > maxDist) break;
        d += s * 0.8;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);

        // Biome coloring: volcanic obsidian rock + glowing bioluminescent veins
        float rockNoise = fbm(p.xz * 0.8);
        vec3 rockCol = mix(vec3(0.03, 0.02, 0.04), vec3(0.12, 0.08, 0.15), rockNoise);

        // Bioluminescent pools / rivers in canyon troughs
        if (p.y < 1.1) {
            float pool = smoothstep(1.1, 0.4, p.y);
            vec3 bioGlow = mix(vec3(0.0, 1.0, 0.85), vec3(0.8, 0.1, 1.0), sin(p.z * 0.5 + t * 4.0) * 0.5 + 0.5);
            rockCol = mix(rockCol, bioGlow * 2.5, pool * (0.8 + 0.2 * u_bass));
        }

        // Lighting
        vec3 lDir = normalize(vec3(0.6, 0.8, 1.0));
        float diff = max(dot(n, lDir), 0.0);
        float rim = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);

        vec3 terrainCol = rockCol * (diff * 0.8 + 0.25) + vec3(0.4, 0.2, 0.6) * rim * 0.6;

        // Alien atmospheric distance fog
        float fog = 1.0 - exp(-d * 0.04);
        vec3 fogCol = mix(vec3(0.05, 0.02, 0.1), vec3(0.02, 0.06, 0.12), rd.y * 0.5 + 0.5);
        col = mix(terrainCol, fogCol, fog);
    }

    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.6;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}