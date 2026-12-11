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
// Layer 2: 3D Core (Mandelbulb + Mycelium threads)
// ============================================================================



uniform float u_intensity;

uniform float u_seed;

#define MAX_STEPS       128
#define MAX_DIST        30.0
#define SURF_DIST       0.0015

mat2 rot(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
}

float hash1(float n) {
    return fract(sin(n * 127.1) * 43758.5453);
}

float smoothMin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
}

vec3 paletteColor(float t) {
    vec3 a = vec3(0.5, 0.5, 0.5);
    vec3 b = vec3(0.5, 0.5, 0.5);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.263, 0.416, 0.557);
    return a + b * cos(6.28318 * (c * t + d));
}

float fungalBulbDE(vec3 p, float power) {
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
        z = zr * vec3(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta));
        z += p;
    }
    return 0.5 * log(r) * r / dr;
}

float myceliumDE(vec3 p, float t) {
    float angle = atan(p.z, p.x);
    float distFromCenter = length(p.xz);
    float height = p.y;
    float arcRadius = 1.5 + sin(angle * 6.0 + t * 0.3) * 0.3;
    float arcDist = abs(distFromCenter - arcRadius) + abs(height) * 0.5;
    float branch = abs(distFromCenter - (2.0 + sin(angle * 4.0 - t * 0.2) * 0.5)) + abs(height + 0.3) * 0.3;
    float thread = abs(distFromCenter - (2.8 + sin(angle * 8.0 + t * 0.5 + u_treble * 2.0) * 0.2)) + abs(height - 0.2) * 0.4;
    return min(min(arcDist, branch), thread) - 0.02;
}

float sporeClusterDE(vec3 p, float seed) {
    vec3 cell = floor(p * 3.0);
    vec3 fr = fract(p * 3.0) - 0.5;
    float rnd = hash1(seed + cell.x * 37.0 + cell.y * 13.0 + cell.z * 7.0);
    float radius = 0.03 + rnd * 0.04;
    return length(fr) - radius;
}

float sceneDE(vec3 p) {
    float power = clamp(u_seed + u_bass * 3.0 + u_intensity * 1.5, 2.0, 12.0);
    float dCore = fungalBulbDE(p, power);
    float myceliumStrength = smoothstep(0.15, 0.4, u_bass) * 0.7;
    float dMycelium = myceliumDE(p, u_time);
    float sporeStrength = smoothstep(0.2, 0.5, u_mid + u_treble * 0.5) * 0.5;
    float dSpores = sporeClusterDE(p, u_time * 0.1);
    float d = dCore;
    d = smoothMin(d, dMycelium + 0.5, myceliumStrength);
    d = smoothMin(d, dSpores + 1.2, sporeStrength * 0.3);
    return d;
}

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

vec3 getNormal(vec3 p) {
    vec2 e = vec2(0.005, 0.0);
    return normalize(vec3(
        sceneDE(p + e.xyy) - sceneDE(p - e.xyy),
        sceneDE(p + e.yxy) - sceneDE(p - e.yxy),
        sceneDE(p + e.yyx) - sceneDE(p - e.yyx)
    ));
}

vec3 crystalShards(vec3 p, vec3 viewDir) {
    float kickAmt = max(u_intensity - 0.25, 0.0) * 2.0;
    if (kickAmt < 0.01) return vec3(0.0);
    float shardAngle = hash1(floor(length(p) * 5.0) + 42.0) * 3.14159265 * 2.0;
    float shardElevation = hash1(floor(length(p) * 5.0) + 99.0) * 0.8 - 0.4;
    vec3 shardAxis = vec3(
        cos(shardAngle) * cos(shardElevation),
        sin(shardElevation),
        sin(shardAngle) * cos(shardElevation)
    );
    float along = dot(p, shardAxis);
    float fromAxis = length(p - shardAxis * along);
    float shardLen = 0.5 + u_intensity * 1.5;
    float inLen = smoothstep(0.0, shardLen, along) * smoothstep(shardLen, 0.0, along);
    float inThick = smoothstep(0.08, 0.0, fromAxis);
    float shard = inLen * inThick;
    vec3 shardCol = mix(vec3(0.8, 0.9, 1.0), vec3(0.7, 0.3, 1.0), fromAxis * 8.0);
    shardCol *= (1.0 + u_intensity * 0.35);
    return shardCol * shard * kickAmt * 0.12;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;

    float camDist = 3.2 - u_bass * 0.6 - u_intensity * 0.4;
    float fov = 1.6 + u_intensity * 0.4;
    vec3 ro = vec3(0.0, 0.0, -camDist);
    vec2 rotXY = vec2(
        u_time * 0.02 + u_bass * 0.3 + u_intensity * 0.1,
        sin(u_time * 0.015) * 0.3 + u_mid * 0.2
    );
    ro.yz *= rot(rotXY.x);
    ro.xz *= rot(rotXY.y);
    vec3 rd = normalize(vec3(uv * fov, 1.0));
    rd.yz *= rot(rotXY.x);
    rd.xz *= rot(rotXY.y);

    float d = rayMarch(ro, rd);
    vec3 col = vec3(0.0);
    float alpha = 0.0;

    if (d < MAX_DIST) {
        vec3 p = ro + rd * d;
        vec3 n = getNormal(p);

        vec3 lightPos = vec3(
            3.0 * cos(u_time * 0.4 + u_bass * 0.5),
            2.0 * sin(u_time * 0.3),
            3.0 * sin(u_time * 0.4 + u_bass * 0.5)
        );
        vec3 l = normalize(lightPos - p);
        vec3 v = normalize(-rd);
        vec3 h = normalize(l + v);

        float palIdx = fract(length(p) * 0.08 + u_time * 0.015 + u_mid * 0.1);
        vec3 matCol = paletteColor(palIdx);

        matCol = mix(matCol, matCol * 1.5, u_intensity * 0.9);
        matCol = mix(matCol, matCol * 0.75, u_treble * 0.7);
        matCol = mix(matCol, matCol * 0.6, u_bass * 0.6);

        float diff = max(dot(n, l), 0.0);
        float spec = pow(max(dot(n, h), 0.0), 24.0);
        float sss = pow(max(dot(n, -l), 0.0), 2.0) * 0.25;

        float glowAccum = 0.0;
        float glowD = 0.0;
        for (int i = 0; i < 20; i++) {
            vec3 gp = ro + rd * glowD;
            float gd = sceneDE(gp);
            glowAccum += exp(-abs(gd) * 2.5);
            glowD += abs(gd) * 0.6;
            if (glowD > MAX_DIST) break;
        }
        vec3 glowCol = paletteColor(palIdx + 0.2);

        col = matCol * (diff * 0.2 + sss * 0.25 + 0.04);
        col += vec3(0.15, 0.17, 0.2) * spec * 0.1;
        col += matCol * (0.04 + u_intensity * 0.12 + u_treble * 0.06);
        col += glowCol * glowAccum * 0.015 * (1.0 + u_intensity * 0.35 + u_treble * 0.25);

        col += crystalShards(p, rd);
        
        alpha = 1.0 - smoothstep(0.0, MAX_DIST * 0.5, d);
    }

    fragColor = vec4(col, alpha);
}