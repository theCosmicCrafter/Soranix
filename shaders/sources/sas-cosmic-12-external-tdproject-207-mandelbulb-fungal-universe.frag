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

// ============================================================================
// Crystalline Mycelium — Fungal Universe Audio-Reactive Fractal Shader
// Place in /project1/mandelbulb/glsl1_pixel (GLSL TOP Pixel Shader)
// ============================================================================
// The Mandelbulb becomes a glowing alien fungal core. From it:
//   - Mycelial threads (thin curved arcs) spread outward like gills
//   - Spore particles drift lazily, lighting up on high frequencies
//   - Crystalline shards pierce outward on kick drums
//   - Everything breathes, pulses, glows — organic, not mechanical
//
// Required uniforms (wired from audio_analyzer CHOP via TOP):
//   u_bass   - Low frequency band energy (u_bass)
//   u_mid   - Mid frequency band energy
//   u_treble  - High frequency band energy
//   u_intensity  - Kick drum transient (0-1, peaks on beats)
//   u_treble - Snare drum transient
//   u_time  - absTime.seconds
//   u_seed - Base Mandelbulb power parameter (from UI slider, default ~8)
//   u_resolution - vec2 render resolution
// ============================================================================



uniform float u_intensity;

uniform float u_seed;

// ---- Constants ----
#define MAX_STEPS       128
#define MAX_DIST        30.0
#define SURF_DIST       0.0015
#define PI              3.14159265

// ---- Helper Functions ----
mat2 rot(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
}

float hash1(float n) {
    return fract(sin(n * 127.1) * 43758.5453);
}

vec3 hash3(float n) {
    return vec3(
        hash1(n + 0.0),
        hash1(n + 57.3),
        hash1(n + 113.7)
    );
}

float smoothMin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
}

// ---- Organic Fractal SDFs ----
// The fungal core: Mandelbulb with organic wobble
float fungalBulbDE(vec3 p, float power) {
    // Organic wobble — the bulb breathes
    float breathe = sin(u_time * 0.7 + p.y * 2.0) * 0.03 * (1.0 + u_bass * 0.5);
    p += vec3(breathe, breathe * 0.5, breathe * 0.7);

    vec3 z = p;
    float dr = 1.0;
    float r = 0.0;
    for (int i = 0; i < 12; i++) {
        r = length(z);
        if (r > 4.0) break;
        float theta = acos(clamp(z.z / r, -1.0, 1.0));
        float phi = atan(z.y, z.x);
        dr = pow(r, power - 1.0) * power * dr + 1.0;
        float zr = pow(r, power);
        theta *= power;
        phi *= power;
        z = zr * vec3(
            sin(theta) * cos(phi),
            sin(theta) * sin(phi),
            cos(theta)
        );
        z += p;
    }
    return 0.5 * log(r) * r / dr;
}

// Mycelial branch SDF — curved tubes spreading outward
float myceliumDE(vec3 p, float t) {
    // Branch out from center in curved arcs
    float angle = atan(p.z, p.x);
    float distFromCenter = length(p.xz);
    float height = p.y;

    // Curved gill-like arcs
    float arcRadius = 1.5 + sin(angle * 6.0 + t * 0.3) * 0.3;
    float arcDist = abs(distFromCenter - arcRadius) + abs(height) * 0.5;

    // Secondary branching
    float branch = abs(distFromCenter - (2.0 + sin(angle * 4.0 - t * 0.2) * 0.5)) + abs(height + 0.3) * 0.3;

    // Tertiary fine threads (react to high frequencies)
    float thread = abs(distFromCenter - (2.8 + sin(angle * 8.0 + t * 0.5 + u_treble * 2.0) * 0.2)) + abs(height - 0.2) * 0.4;

    return min(min(arcDist, branch), thread) - 0.02;
}

// Spore cluster SDF
float sporeClusterDE(vec3 p, float seed) {
    vec3 cell = floor(p * 3.0);
    vec3 fr = fract(p * 3.0) - 0.5;
    float rnd = hash1(seed + cell.x * 37.0 + cell.y * 13.0 + cell.z * 7.0);
    float radius = 0.03 + rnd * 0.04;
    return length(fr) - radius;
}

// ---- Scene Distance ----
float sceneDE(vec3 p) {
    // Power breathes with u_bass
    float power = clamp(u_seed + u_bass * 3.0 + u_intensity * 1.5, 2.0, 12.0);

    // Fungal core
    float dCore = fungalBulbDE(p, power);

    // Mycelial arcs (fade in with sustained u_bass)
    float myceliumStrength = smoothstep(0.15, 0.4, u_bass) * 0.7;
    float dMycelium = myceliumDE(p, u_time);

    // Spore clusters (trigger on high/mid)
    float sporeStrength = smoothstep(0.2, 0.5, u_mid + u_treble * 0.5) * 0.5;
    float dSpores = sporeClusterDE(p, u_time * 0.1);

    // Smooth blend everything together organically
    float d = dCore;
    d = smoothMin(d, dMycelium + 0.5, myceliumStrength);  // +0.5 pushes mycelium outward
    d = smoothMin(d, dSpores + 1.2, sporeStrength * 0.3); // spores float further out

    return d;
}

// ---- Ray Marching ----
float rayMarch(vec3 ro, vec3 rd) {
    float dO = 0.0;
    for (int i = 0; i < MAX_STEPS; i++) {
        vec3 p = ro + rd * dO;
        float dS = sceneDE(p);
        dO += dS;
        if (dO > MAX_DIST || dS < SURF_DIST) break;
    }
    return dO;
}

// ---- Normal Estimation ----
vec3 getNormal(vec3 p) {
    vec2 e = vec2(0.005, 0.0);
    return normalize(vec3(
        sceneDE(p + e.xyy) - sceneDE(p - e.xyy),
        sceneDE(p + e.yxy) - sceneDE(p - e.yxy),
        sceneDE(p + e.yyx) - sceneDE(p - e.yyx)
    ));
}

// ---- Organic Fungal Palette ----
// Deep teal, electric violet, phosphor green
vec3 fungalPalette(float t) {
    // Three core fungal colors
    vec3 teal = vec3(0.0, 0.8, 0.7);      // bioluminescent cyan-teal
    vec3 violet = vec3(0.6, 0.2, 1.0);     // electric purple
    vec3 phosphor = vec3(0.4, 1.0, 0.2);   // toxic green glow

    // Smooth cycling with organic offsets
    float phase1 = fract(t + 0.0);
    float phase2 = fract(t + 0.33);
    float phase3 = fract(t + 0.66);

    vec3 col = vec3(0.0);
    col += teal * smoothstep(0.0, 0.3, phase1) * smoothstep(0.7, 0.3, phase1);
    col += violet * smoothstep(0.0, 0.3, phase2) * smoothstep(0.7, 0.3, phase2);
    col += phosphor * smoothstep(0.0, 0.3, phase3) * smoothstep(0.7, 0.3, phase3);

    return col;
}

// ---- Triangular Crystal Shard (kick drum burst) ----
// Returns color contribution from crystalline shards piercing outward on beats
vec3 crystalShards(vec3 p, vec3 viewDir) {
    // Only visible on strong kicks
    float kickAmt = max(u_intensity - 0.25, 0.0) * 2.0;
    if (kickAmt < 0.01) return vec3(0.0);

    // Shard direction — radiating outward from center
    vec3 toCenter = normalize(p);
    // Randomized shard angles based on position hash
    float shardAngle = hash1(floor(length(p) * 5.0) + 42.0) * PI * 2.0;
    float shardElevation = hash1(floor(length(p) * 5.0) + 99.0) * 0.8 - 0.4;

    // Triangle profile along the shard axis
    vec3 shardAxis = vec3(
        cos(shardAngle) * cos(shardElevation),
        sin(shardElevation),
        sin(shardAngle) * cos(shardElevation)
    );
    float along = dot(p, shardAxis);
    float fromAxis = length(p - shardAxis * along);

    // Shard geometry: thin spike with triangular cross-section glow
    float shardLen = 0.5 + u_intensity * 1.5;
    float inLen = smoothstep(0.0, shardLen, along) * smoothstep(shardLen, 0.0, along);
    float inThick = smoothstep(0.08, 0.0, fromAxis);
    float shard = inLen * inThick;

    // Shard color: bright white-hot core with violet edges
    vec3 shardCol = mix(vec3(0.8, 0.9, 1.0), vec3(0.7, 0.3, 1.0), fromAxis * 8.0);
    shardCol *= (1.0 + u_intensity * 3.0);  // super bright on kick

    return shardCol * shard * kickAmt;
}

// ---- Mycelial Ring Arcs (back-rings) ----
// Curved gill-like arcs that emanate from the fungal core
vec3 mycelialRings(vec3 p, float t) {
    float dist = length(p.xz);
    float height = p.y;
    float angle = atan(p.z, p.x);

    // Concentric arcs with organic wave distortion
    float ringSpacing = 0.6;
    float rings = 0.0;
    vec3 ringCol = vec3(0.0);

    for (int i = 0; i < 6; i++) {
        float ri = float(i);
        float radius = 1.5 + ri * ringSpacing;
        // Sine-wave distortion driven by audio
        float wave = sin(angle * (3.0 + ri) + t * (0.5 + ri * 0.1) + u_bass * 2.0) * (0.1 + u_mid * 0.2);
        float distortedRadius = radius + wave;

        float ringDist = abs(dist - distortedRadius);
        float ringWidth = 0.03 + u_treble * 0.02;
        float ring = smoothstep(ringWidth, 0.0, ringDist);

        // Fade rings that are above/below the "gill plane"
        float planeFade = smoothstep(0.8, 0.0, abs(height + sin(angle * 2.0 + ri) * 0.3));
        ring *= planeFade;

        // Color per ring: teal → violet → phosphor
        vec3 rc = fungalPalette(ri * 0.15 + t * 0.02);
        rc *= (1.0 + u_intensity * 0.5 + u_bass * 0.3);  // brighten with audio

        ringCol += rc * ring * (0.5 + u_mid * 0.5);
        rings += ring;
    }

    return ringCol * smoothstep(6.0, 1.0, dist);  // fade distant rings
}

// ---- Spore Particle Drift ----
vec3 sporeLayer(vec2 uv, float t) {
    vec3 sporeAccum = vec3(0.0);

    // Multiple spore layers at different depths
    for (int layer = 0; layer < 3; layer++) {
        float lf = float(layer);
        vec2 puv = uv * (8.0 + lf * 4.0);
        vec2 pId = floor(puv);
        vec2 pFr = fract(puv) - 0.5;

        float seed = pId.x * 37.0 + pId.y * 13.0 + lf * 100.0;
        float rnd = hash1(seed);

        // Spores drift upward and outward over u_time
        float driftX = sin(t * 0.3 + rnd * 6.28) * 0.2;
        float driftY = t * 0.05 * (0.5 + rnd * 0.5);  // drift upward
        pFr += vec2(driftX, driftY);
        pFr = fract(pFr + 0.5) - 0.5;

        // Spore size varies
        float sz = (0.015 + rnd * 0.02) * (1.0 + u_treble * 0.4);
        float spore = smoothstep(sz, 0.0, length(pFr));

        // Spore color: phosphor green, light up on high frequencies
        vec3 sc = vec3(0.3 + u_treble * 0.4, 0.8 + u_treble * 0.2, 0.2);
        sc = mix(sc, vec3(0.8, 1.0, 0.6), u_treble * 0.6);  // brighten on highs

        // Shimmer
        float shimmer = 0.7 + 0.3 * sin(t * 4.0 + rnd * 10.0 + u_treble * 5.0);

        sporeAccum += sc * spore * shimmer * 0.4;
    }

    return sporeAccum;
}

// ---- Main ----
void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;

    // ---- Camera with fungal breathing ----
    float camDist = 3.5 - u_bass * 0.5 - u_intensity * 0.3;
    float fov = 1.5 + u_intensity * 0.2;

    vec3 ro = vec3(0.0, 0.0, -camDist);

    // Camera rotates slowly, driven by u_bass
    vec2 rotXY = vec2(
        u_time * 0.02 + u_bass * 0.3 + u_intensity * 0.1,
        sin(u_time * 0.015) * 0.3 + u_mid * 0.2
    );
    ro.yz *= rot(rotXY.x);
    ro.xz *= rot(rotXY.y);

    vec3 rd = normalize(vec3(uv * fov, 1.0));
    rd.yz *= rot(rotXY.x);
    rd.xz *= rot(rotXY.y);

    // ---- Ray March ----
    float d = rayMarch(ro, rd);

    // ---- Shading ----
    vec3 col = vec3(0.0);

    // Background: deep fungal void
    col = vec3(0.01, 0.02, 0.03) * (1.0 + u_bass * 0.3);

    if (d < MAX_DIST) {
        vec3 p = ro + rd * d;
        vec3 n = getNormal(p);

        // Light orbits organically
        vec3 lightPos = vec3(
            3.0 * cos(u_time * 0.4 + u_bass * 0.5),
            2.0 * sin(u_time * 0.3),
            3.0 * sin(u_time * 0.4 + u_bass * 0.5)
        );
        vec3 l = normalize(lightPos - p);
        vec3 v = normalize(-rd);
        vec3 h = normalize(l + v);

        // ---- Fungal Color ----
        float palIdx = fract(length(p) * 0.08 + u_time * 0.015 + u_mid * 0.1);
        vec3 matCol = fungalPalette(palIdx);

        // Boost on transients
        matCol = mix(matCol, matCol * 2.5, u_intensity * 0.6);
        matCol = mix(matCol, matCol * 1.8, u_treble * 0.4);

        // ---- Organic Shading ----
        float diff = max(dot(n, l), 0.0);
        float spec = pow(max(dot(n, h), 0.0), 24.0);

        // Subsurface scattering feel (glow from within)
        float sss = pow(max(dot(n, -l), 0.0), 2.0) * 0.3;

        // ---- Glow along ray ----
        float glowAccum = 0.0;
        float glowD = 0.0;
        for (int i = 0; i < 20; i++) {
            vec3 gp = ro + rd * glowD;
            float gd = sceneDE(gp);
            glowAccum += exp(-abs(gd) * 2.5);
            glowD += abs(gd) * 0.6;
            if (glowD > MAX_DIST) break;
        }
        vec3 glowCol = fungalPalette(palIdx + 0.2);

        // Assemble
        col = matCol * (diff * 0.6 + sss + 0.1);       // diffuse + subsurface
        col += vec3(0.7, 0.9, 1.0) * spec * 0.3;        // specular
        col += matCol * (0.05 + u_intensity * 0.3 + u_treble * 0.15);  // emissive
        col += glowCol * glowAccum * 0.03 * (1.0 + u_intensity * 1.5 + u_treble * 0.8);

        // ---- Add Crystal Shards on Kick ----
        col += crystalShards(p, rd);

        // Fog
        float fog = 1.0 - exp(-d * 0.12);
        col = mix(col, vec3(0.01, 0.02, 0.03), fog);
    }

    // ---- Mycelial Arc Rings (behind/around the core) ----
    // Project ray to estimate background ring contribution
    vec3 farP = ro + rd * 8.0;
    col += mycelialRings(farP, u_time) * 0.5;

    // ---- Spore Overlay (screen-space) ----
    col += sporeLayer(uv, u_time) * (1.0 + u_treble * 0.5);

    // ---- Post FX ----
    // Tone mapping
    col = col / (1.0 + col * 0.3);
    col = pow(col, vec3(0.4545));

    // Vignette (organic, not circular — elliptical)
    float vig = 1.0 - length(uv * vec2(0.8, 1.0)) * 0.4;
    col *= clamp(vig, 0.3, 1.0);

    // Final brightness pulse
    col *= 1.0 + u_intensity * 0.1 + u_bass * 0.05;

    fragColor = vec4(col, 1.0);
}