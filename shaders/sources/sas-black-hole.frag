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
// 🕳️ General Relativistic Black Hole: 3D Geodesic Ray Bending (Gargantua)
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

vec3 sampleStars(vec3 dir) {
    vec2 uv = dir.xy / (abs(dir.z) + 0.1);
    vec2 p = uv * 35.0;
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    vec2 rnd = hash2(id);
    float d = length(gv - (rnd - 0.5) * 0.7);
    float s = smoothstep(0.06, 0.005, d) * hash(id + 13.5);
    return vec3(0.85, 0.92, 1.0) * s * 0.75;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.4;
    
    // Perfectly framed camera view
    vec3 ro = vec3(0.0, 0.55, -4.2);
    vec3 ta = vec3(0.0, 0.0, 0.0);
    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.35 * ww);
    
    float rs = 0.22; // Schwarzschild event horizon
    vec3 p = ro;
    vec3 col = vec3(0.003, 0.005, 0.01);
    
    float rMin = 100.0;
    float stepSize = 0.085;
    bool hitHorizon = false;
    vec3 diskAccum = vec3(0.0);
    
    // Curved spacetime ray integration
    for (int i = 0; i < 52; i++) {
        float r = length(p);
        rMin = min(rMin, r);
        
        if (r < rs) {
            hitHorizon = true;
            break;
        }
        
        // Deflection acceleration
        vec3 accel = -p * (1.15 * rs / (r * r * r));
        rd = normalize(rd + accel * stepSize);
        
        vec3 pNext = p + rd * stepSize;
        
        // Accretion disk plane intersection (Y = 0)
        if ((p.y > 0.0 && pNext.y <= 0.0) || (p.y < 0.0 && pNext.y >= 0.0)) {
            float frac = abs(p.y) / (abs(p.y) + abs(pNext.y) + 0.0001);
            vec3 hitPos = mix(p, pNext, frac);
            float rDisk = length(hitPos.xz);
            
            // Accretion disk limits
            if (rDisk > rs * 1.4 && rDisk < rs * 5.2) {
                float phi = atan(hitPos.z, hitPos.x);
                float keplerian = t * 2.2 + 0.7 / (rDisk + 0.1);
                float swirl = phi + keplerian;
                
                float dust = noise(vec2(swirl * 4.0, rDisk * 7.0)) * 0.5 + 0.5;
                float diskProfile = exp(-pow(rDisk - rs * 2.6, 2.0) * 4.2);
                
                // Relativistic Doppler beaming
                float doppler = clamp(1.0 - hitPos.x * 0.82, 0.25, 2.4);
                
                vec3 diskCol = mix(vec3(1.0, 0.42, 0.05), vec3(1.0, 0.94, 0.8), diskProfile * 0.8);
                diskAccum += diskCol * diskProfile * dust * doppler * 2.6;
            }
        }
        p = pNext;
    }
    
    col += diskAccum;
    
    if (!hitHorizon) {
        col += sampleStars(rd);
    }
    
    // Luminous photon sphere at r = 1.5 * rs
    float photonRing = exp(-pow(rMin - rs * 1.25, 2.0) * 550.0);
    col += vec3(1.0, 0.88, 0.6) * photonRing * 3.6;
    
    // Pure black event horizon
    if (hitHorizon || rMin < rs) {
        col = vec3(0.0);
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}