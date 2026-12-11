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
// 🌊 3D Gerstner Ocean Seascape with Subsurface Scattering & Sunset Glint
// -----------------------------------------------------------------------------

mat2 rot(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
}

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// Trochoidal Gerstner Wave summation
float oceanHeight(vec2 p, float t, out float crestFoam) {
    float h = 0.0;
    float weight = 1.0;
    float freq = 0.22;
    float speed = 1.4;
    float foamAcc = 0.0;
    
    // Wave train 1: Long ocean swell
    vec2 d1 = normalize(vec2(0.8, 0.6));
    float ph1 = dot(p, d1) * freq - t * speed;
    float w1 = pow(0.5 + 0.5 * sin(ph1), 2.2);
    h += w1 * 0.9;
    foamAcc += pow(max(0.0, sin(ph1)), 8.0) * 0.4;
    
    // Wave train 2: Cross sea
    vec2 d2 = normalize(vec2(-0.5, 0.86));
    float ph2 = dot(p, d2) * freq * 1.8 - t * speed * 1.3;
    float w2 = pow(0.5 + 0.5 * sin(ph2), 2.0);
    h += w2 * 0.55;
    foamAcc += pow(max(0.0, sin(ph2)), 6.0) * 0.35;
    
    // Wave train 3 & 4: Choppy surface wind waves
    vec2 d3 = normalize(vec2(0.3, -0.95));
    float ph3 = dot(p, d3) * freq * 3.7 - t * speed * 1.8;
    h += sin(ph3) * 0.25;
    
    vec2 d4 = normalize(vec2(0.9, -0.4));
    float ph4 = dot(p, d4) * freq * 7.2 - t * speed * 2.5;
    h += sin(ph4) * 0.12;
    
    // Capillary micro ripples
    h += noise(p * 2.5 + t * 0.6) * 0.08;
    h += noise(p * 6.0 - t * 1.2) * 0.04;
    
    crestFoam = clamp(foamAcc + noise(p * 4.0 + t * 0.5) * 0.3, 0.0, 1.0);
    return h;
}

vec3 getOceanNormal(vec2 p, float t, float eps, out float foam) {
    float h = oceanHeight(p, t, foam);
    float dummy;
    float hx = oceanHeight(p + vec2(eps, 0.0), t, dummy);
    float hy = oceanHeight(p + vec2(0.0, eps), t, dummy);
    return normalize(vec3(h - hx, eps, h - hy));
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.9;
    
    // Camera ray
    vec3 ro = vec3(0.0, 3.2, -6.0);
    vec3 ta = vec3(0.0, 1.2, 10.0);
    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.2 * ww);
    
    // Sun position (sunset / golden hour)
    vec3 sunDir = normalize(vec3(0.15, 0.12, 1.0));
    
    // Sky gradient with Mie solar disc
    float skyH = max(rd.y, 0.0);
    vec3 skyBase = mix(vec3(0.95, 0.45, 0.15), vec3(0.1, 0.22, 0.45), pow(skyH, 0.6));
    skyBase = mix(skyBase, vec3(0.05, 0.08, 0.18), pow(skyH, 1.5));
    
    // Solar corona
    float sunDot = max(dot(rd, sunDir), 0.0);
    vec3 sunCorona = vec3(1.0, 0.85, 0.5) * pow(sunDot, 64.0) * 1.5;
    sunCorona += vec3(1.0, 0.5, 0.1) * pow(sunDot, 8.0) * 0.8;
    vec3 sky = skyBase + sunCorona;
    
    // Horizon ray test
    vec3 col = sky;
    
    if (rd.y < 0.0) {
        // Raymarch water surface
        float tSea = (3.2 - 0.8) / -rd.y; // Flat plane approx start
        float d = max(1.0, tSea * 0.3);
        vec3 p = ro + rd * d;
        
        float crestFoam = 0.0;
        for (int i = 0; i < 45; i++) {
            float h = oceanHeight(p.xz, t, crestFoam);
            float diff = p.y - h;
            if (abs(diff) < 0.015 * d || d > 120.0) break;
            d += diff * 0.45;
            p = ro + rd * d;
        }
        
        if (d < 120.0) {
            float eps = 0.02 * (1.0 + d * 0.05);
            vec3 n = getOceanNormal(p.xz, t, eps, crestFoam);
            
            // Fresnel reflection
            float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 4.0);
            fresnel = mix(0.04, 0.95, fresnel);
            
            // Deep water vs shallow turquoise subsurface scattering (SSS)
            vec3 deepWater = vec3(0.015, 0.06, 0.12);
            vec3 shallowWater = vec3(0.02, 0.22, 0.28);
            
            // Subsurface light when looking towards sun through wave crests
            float sss = pow(max(0.0, dot(sunDir, -rd)), 4.0) * max(0.0, n.y) * 0.6;
            vec3 waterColor = mix(deepWater, shallowWater, sss * 1.5);
            
            // Reflection
            vec3 refDir = reflect(rd, n);
            float refSunDot = max(dot(refDir, sunDir), 0.0);
            vec3 refSky = mix(vec3(0.9, 0.45, 0.15), vec3(0.12, 0.25, 0.5), max(refDir.y, 0.0));
            
            // Sun specular glint across water
            float spec = pow(refSunDot, 128.0) * 3.5;
            spec += pow(refSunDot, 16.0) * 0.6;
            vec3 sunGlint = vec3(1.0, 0.85, 0.6) * spec;
            
            col = mix(waterColor, refSky, fresnel);
            col += sunGlint;
            
            // Sea foam on crests
            vec3 foamCol = vec3(0.92, 0.95, 0.98);
            col = mix(col, foamCol, smoothstep(0.45, 0.85, crestFoam) * 0.85);
            
            // Atmospheric distance fog
            float fog = 1.0 - exp(-d * 0.018);
            col = mix(col, skyBase, fog);
        }
    }
    
    // Vignette and tone grading
    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.35;
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.9 + 0.2 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}