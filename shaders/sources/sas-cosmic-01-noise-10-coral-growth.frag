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

uniform float u_bpm;



uniform float u_intensity;
uniform float u_seed;

// -----------------------------------------------------------------------------
// Common helpers
// -----------------------------------------------------------------------------
vec2 centered() {
    return (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
}

vec2 ratioUV() {
    return gl_FragCoord.xy / u_resolution;
}

float hash(float p) { return fract(sin(p * 127.1) * 43758.5453); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

vec2 hash2(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}

vec3 hash3(vec3 p) {
    return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)),
                         dot(p, vec3(269.5, 183.3, 246.1)),
                         dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec3(1.0, 0.0, 0.0));
    float c = hash(i + vec3(0.0, 1.0, 0.0));
    float d = hash(i + vec3(1.0, 1.0, 0.0));
    float e = hash(i + vec3(0.0, 0.0, 1.0));
    float f1 = hash(i + vec3(1.0, 0.0, 1.0));
    float g = hash(i + vec3(0.0, 1.0, 1.0));
    float h = hash(i + vec3(1.0, 1.0, 1.0));
    return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y),
               mix(mix(e, f1, f.x), mix(g, h, f.x), f.y), f.z);
}

float snoise(vec3 v) {
    vec3 i = floor(v + dot(v, vec3(1.0 / 3.0)));
    vec3 x0 = v - i + dot(i, vec3(1.0 / 6.0));
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + 1.0 / 6.0;
    vec3 x2 = x0 - i2 + 1.0 / 3.0;
    vec3 x3 = x0 - 0.5;
    vec3 p = hash3(i);
    vec4 j = vec4(p.x, hash3(i + i1).x, hash3(i + i2).x, hash3(i + 1.0).x);
    j = 49.0 * fract(j * 0.142857142857);
    vec4 x_ = floor(j);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * 0.142857142857 + 0.142857142857;
    vec4 y = y_ * 0.142857142857 + 0.142857142857;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = 1.79284291400159 - 0.85373472095314 * vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p, int oct) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < oct; i++) {
        v += a * snoise(p);
        p *= 2.0;
        a *= 0.5;
    }
    return v;
}

float fbm(vec2 p, int oct) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < oct; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
    }
    return v;
}

mat2 rot(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
}

float circle(vec2 uv, float r) { return length(uv) - r; }

float box(vec2 p, vec2 b) {
    vec2 d = abs(p) - b;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

vec2 polar(vec2 p) { return vec2(length(p), atan(p.y, p.x)); }

// -

void main() {
    vec2 uv = centered();
    float t = u_time * 0.06;
    vec2 p = uv * 4.0 + rot(t * 0.1) * uv * 0.3;
    float reef = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
        float fi = float(i);
        vec2 q = p * (1.0 + fi * 0.7) + t * vec2(0.05, 0.02);
        float n = snoise(vec3(q, t + fi + u_seed * 0.05));
        reef += a * (n * 0.5 + 0.5);
        a *= 0.5;
    }
    float veins = abs(snoise(vec3(uv * 8.0, t * 0.2)));
    veins = pow(1.0 - veins, 8.0);
    vec2 grid = fract(uv * 20.0) - 0.5;
    float polyps = 1.0 - smoothstep(0.0, 0.35, length(grid));
    polyps *= smoothstep(0.3, 0.7, reef);
    float caustic = 0.0;
    for (int i = 0; i < 3; i++) {
        float fi = float(i);
        vec2 c = uv * (3.0 + fi) + t * vec2(0.2, 0.15);
        caustic += abs(sin(c.x + snoise(vec3(c, t)))) * pow(0.5, fi);
    }
    caustic = pow(caustic, 3.0);
    // Reef palette: sand, pink coral, orange sponge, deep shadow
    vec3 sand = vec3(0.18, 0.15, 0.10);
    vec3 shadow = vec3(0.05, 0.08, 0.10);
    vec3 coralPink = vec3(0.9, 0.45, 0.4);
    vec3 coralOrange = vec3(0.95, 0.6, 0.25);
    vec3 sponge = vec3(0.5, 0.75, 0.35);
    float ridge = fbm(vec3(uv * 2.0 + u_seed * 0.05, t * 0.1), 3);
    vec3 col = mix(shadow, sand, smoothstep(0.2, 0.6, reef));
    col = mix(col, coralPink, smoothstep(0.4, 0.7, reef + ridge * 0.1));
    col = mix(col, coralOrange, smoothstep(0.6, 0.9, reef));
    col = mix(col, sponge, polyps * 0.6);
    col += vec3(0.25, 0.4, 0.45) * caustic * (0.4 + 0.6 * reef);
    col += vec3(0.05, 0.08, 0.06) * veins * (1.0 - reef);
    col *= 0.8 + 0.4 * sin(uv.y * 20.0 + t) * reef;
    col += vec3(0.03, 0.05, 0.04) * u_mid;
    col *= 1.0 - dot(uv, uv) * 0.2;
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}