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

uniform vec2 u_mouse;
uniform float u_intensity;



// -----------------------------------------------------------------------------
// 🌀 3D Spiral Galaxy: Pinpoint Stars, Logarithmic Spiral Arms & Dust Lanes
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453123); }

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.1 + vec2(3.1, 7.4);
        a *= 0.5;
    }
    return v;
}

// Crisp pinpoint stars
float stars(vec2 uv, float scale) {
    vec2 p = uv * scale;
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    vec2 rnd = hash2(id);
    float d = length(gv - (rnd - 0.5) * 0.7);
    float size = hash(id + 17.3);
    float twinkle = 0.6 + 0.4 * sin(u_time * 4.0 + rnd.x * 6.28);
    return smoothstep(0.06, 0.005, d) * size * twinkle;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.22;
    
    // Background starry sky with pinpoint stars
    vec3 col = vec3(0.004, 0.006, 0.012);
    col += vec3(0.8, 0.9, 1.0) * stars(uv, 45.0) * 0.65;
    col += vec3(0.9, 0.95, 1.0) * stars(uv, 90.0) * 0.4;
    
    // Galactic 3D tilt
    vec2 p = uv;
    p.y *= 1.85; // Tilt foreshortening
    p = rot(0.38) * p;
    
    float r = length(p);
    float phi = atan(p.y, p.x);
    
    // Differential galactic rotation
    float rotSpeed = t * 0.75 + 0.35 / (r + 0.12);
    float armAngle = phi + rotSpeed;
    
    // Logarithmic spiral arms
    float arm1 = cos(armAngle * 2.0 - log(r + 0.01) * 3.6);
    arm1 = pow(0.5 + 0.5 * arm1, 2.8);
    
    // Secondary spurs & stellar clusters
    float spurs = sin(armAngle * 4.0 - log(r + 0.01) * 6.0);
    spurs = pow(0.5 + 0.5 * spurs, 4.0) * 0.35;
    
    float totalArmDensity = (arm1 + spurs) * exp(-r * 1.9);
    
    // Galactic bulge
    float coreBulge = exp(-r * r * 35.0) * 2.2;
    float coreAura = exp(-r * 4.0) * 0.85;
    
    // Color gradient
    vec3 outerArmCol = vec3(0.3, 0.65, 1.0);  // Blue O/B young stars
    vec3 innerCoreCol = vec3(1.0, 0.88, 0.6); // Warm population II stars
    vec3 hIIRegions = vec3(1.0, 0.2, 0.55);   // Star-forming emission nebulae
    
    vec3 armColor = mix(innerCoreCol, outerArmCol, smoothstep(0.08, 0.65, r));
    
    // Pink HII starburst spots
    float starburst = pow(noise(p * 8.0 - rotSpeed), 3.0) * totalArmDensity * 2.0;
    armColor += hIIRegions * starburst;
    
    // Dark interstellar dust absorption lanes
    float dustNoise = fbm(p * 5.5 + rotSpeed * 0.5);
    float dustLane = smoothstep(0.35, 0.65, dustNoise) * exp(-r * 2.0);
    
    // Combine galaxy layers
    vec3 galaxyCol = armColor * totalArmDensity * 1.8;
    galaxyCol *= (1.0 - dustLane * 0.78);
    galaxyCol += vec3(1.0, 0.92, 0.75) * (coreBulge + coreAura);
    
    col += galaxyCol;
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}