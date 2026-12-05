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
// 💫 Supermassive Quasar: Blazing Accretion Disk, Polar Jets & Pinpoint Stars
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
        p = p * 2.08 + vec2(2.1, 7.3);
        a *= 0.5;
    }
    return v;
}

float stars(vec2 uv, float scale) {
    vec2 p = uv * scale;
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    vec2 rnd = hash2(id);
    float d = length(gv - (rnd - 0.5) * 0.7);
    return smoothstep(0.06, 0.005, d) * hash(id + 11.3);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.5;
    
    vec3 col = vec3(0.005, 0.007, 0.015);
    col += vec3(0.85, 0.92, 1.0) * stars(uv, 40.0) * 0.6;
    col += vec3(0.9, 0.95, 1.0) * stars(uv, 80.0) * 0.4;
    
    // Relativistic polar plasma jet along Y axis
    float jetY = abs(uv.y);
    float jetX = abs(uv.x);
    if (jetY > 0.05) {
        float beamWidth = 0.012 + jetY * 0.045;
        float jetCore = exp(-jetX / beamWidth * 3.8);
        float knots = sin(jetY * 28.0 - t * 15.0) * 0.5 + 0.5;
        jetCore *= (0.75 + 0.5 * knots);
        
        vec3 jetCol = mix(vec3(0.1, 0.5, 1.0), vec3(0.9, 0.95, 1.0), jetCore);
        col += jetCol * jetCore * exp(-jetY * 0.35) * 2.8;
    }
    
    // Accretion disk
    vec2 diskUV = vec2(uv.x, uv.y * 3.5);
    diskUV = rot(0.15) * diskUV;
    float rDisk = length(diskUV);
    float rs = 0.16; // Event horizon
    
    if (rDisk > rs) {
        float diskAngle = atan(diskUV.y, diskUV.x);
        float keplerSpeed = t * 2.5 + 0.4 / (rDisk - rs + 0.04);
        float dust = fbm(vec2(diskAngle * 3.0 + keplerSpeed, rDisk * 8.0));
        
        float doppler = 1.0 - diskUV.x * 0.85;
        float diskIntensity = exp(-pow(rDisk - 0.38, 2.0) * 9.0) * (0.6 + 0.4 * dust) * doppler;
        
        vec3 diskCol = mix(vec3(1.0, 0.45, 0.1), vec3(0.7, 0.92, 1.0), smoothstep(0.8, 0.22, rDisk));
        col += diskCol * diskIntensity * 3.2;
    }
    
    // Event horizon shadow & inner photon ring
    float rHorizon = length(uv);
    if (rHorizon < rs) {
        col = vec3(0.0);
    } else {
        float photonRing = exp(-pow(rHorizon - rs * 1.25, 2.0) * 550.0);
        col += vec3(0.95, 0.98, 1.0) * photonRing * 3.5;
    }
    
    // Core radiation glow
    col += vec3(0.2, 0.5, 0.9) * exp(-rHorizon * 4.0) * 0.7;
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}