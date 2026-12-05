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
// Layer 3: Volumetric Mycelial Rings (Glow pass)
// ============================================================================



uniform float u_intensity;


float hash1(float n) {
    return fract(sin(n * 127.1) * 43758.5453);
}

vec3 paletteColor(float t) {
    vec3 a = vec3(0.5, 0.5, 0.5);
    vec3 b = vec3(0.5, 0.5, 0.5);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.263, 0.416, 0.557);
    return a + b * cos(6.28318 * (c * t + d));
}

vec3 mycelialRings(vec3 p, float t) {
    float dist = length(p.xz);
    float height = p.y;
    float angle = atan(p.z, p.x);
    float ringSpacing = 0.6;
    vec3 ringCol = vec3(0.0);
    for (int i = 0; i < 6; i++) {
        float ri = float(i);
        float radius = 1.5 + ri * ringSpacing;
        float wave = sin(angle * (3.0 + ri) + t * (0.5 + ri * 0.1) + u_bass * 2.0) * (0.1 + u_mid * 0.2);
        float distortedRadius = radius + wave;
        float ringDist = abs(dist - distortedRadius);
        float ringWidth = 0.03 + u_treble * 0.02;
        float ring = smoothstep(ringWidth, 0.0, ringDist);
        float planeFade = smoothstep(0.8, 0.0, abs(height + sin(angle * 2.0 + ri) * 0.3));
        ring *= planeFade;
        vec3 rc = paletteColor(ri * 0.15 + t * 0.02);
        rc *= (1.0 + u_intensity * 0.5 + u_bass * 0.3);
        ringCol += rc * ring * (0.1 + u_mid * 0.1);
    }
    return ringCol * smoothstep(6.0, 1.0, dist);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;
    float fov = 1.6 + u_intensity * 0.4;
    vec3 ro = vec3(0.0, 0.0, -3.2);
    vec2 rotXY = vec2(
        u_time * 0.02 + u_bass * 0.3 + u_intensity * 0.1,
        sin(u_time * 0.015) * 0.3 + u_mid * 0.2
    );
    float cx = cos(rotXY.x), sx = sin(rotXY.x);
    float cy = cos(rotXY.y), sy = sin(rotXY.y);
    ro.yz = vec2(ro.y * cx - ro.z * sx, ro.y * sx + ro.z * cx);
    ro.xz = vec2(ro.x * cy - ro.z * sy, ro.x * sy + ro.z * cy);
    vec3 rd = normalize(vec3(uv * fov, 1.0));
    rd.yz = vec2(rd.y * cx - rd.z * sx, rd.y * sx + rd.z * cx);
    rd.xz = vec2(rd.x * cy - rd.z * sy, rd.x * sy + rd.z * cy);

    vec3 farP = ro + rd * 8.0;
    vec3 col = mycelialRings(farP, u_time) * 1.8;

    fragColor = vec4(col + vec3(0.04, 0.08, 0.12), 1.0);
}