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
// 🌋 Incandescent Magma Flow: Basalt Crust Fissures & Viscous Convection
// -----------------------------------------------------------------------------

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

vec2 hash2(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453123);
}

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = p * 2.02 + vec2(1.7, 9.2);
        a *= 0.5;
    }
    return v;
}

// Voronoi cell boundaries for tectonic basalt crust plates
vec3 voronoiCrust(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    vec2 mg, mr;
    float md = 8.0;
    
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash2(n + g);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md) {
                md = d;
                mr = r;
                mg = g;
            }
        }
    }
    
    // Distance to edge
    md = 8.0;
    for (int j = -2; j <= 2; j++) {
        for (int i = -2; i <= 2; i++) {
            vec2 g = mg + vec2(float(i), float(j));
            vec2 o = hash2(n + g);
            vec2 r = g + o - f;
            if (dot(mr - r, mr - r) > 0.00001) {
                md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
            }
        }
    }
    return vec3(md, mr);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.35;
    
    // Domain warp for viscous downhill sluggish flow
    vec2 flowDir = vec2(0.1, -1.0) * t * 0.4;
    vec2 p = uv * 3.5 + flowDir;
    
    // Convective turbulence warping
    vec2 q = vec2(fbm(p + vec2(0.0, t * 0.2)), fbm(p + vec2(5.2, 1.3)));
    vec2 r = vec2(fbm(p + 4.0 * q + vec2(1.7, 9.2)), fbm(p + 4.0 * q + vec2(8.3, 2.8)));
    vec2 warpedP = p + 0.6 * r;
    
    // Basalt crust Voronoi fissures
    vec3 vor = voronoiCrust(warpedP * 1.2);
    float fissureDist = vor.x;
    
    // Crust vs liquid lava split
    float fissureWidth = 0.18 + 0.06 * sin(t + warpedP.x * 2.0);
    float lavaMask = 1.0 - smoothstep(0.02, fissureWidth, fissureDist);
    
    // Liquid lava thermal noise (convective incandescent core)
    float lavaDetail = fbm(warpedP * 5.0 - vec2(0.0, t * 1.2));
    float heat = lavaMask * (0.65 + 0.35 * lavaDetail);
    
    // 1200 C Incandescent temperature ramp
    vec3 lavaColor;
    if (heat > 0.75) {
        lavaColor = mix(vec3(1.0, 0.55, 0.05), vec3(1.0, 0.98, 0.85), (heat - 0.75) / 0.25); // White-hot core
    } else if (heat > 0.4) {
        lavaColor = mix(vec3(0.9, 0.12, 0.01), vec3(1.0, 0.65, 0.05), (heat - 0.4) / 0.35); // Fiery orange
    } else {
        lavaColor = mix(vec3(0.2, 0.02, 0.0), vec3(0.85, 0.1, 0.01), heat / 0.4);            // Dark cherry red
    }
    
    // Cooling dark basalt rock plates
    float rockFbm = fbm(p * 3.0);
    vec3 basaltCrust = mix(vec3(0.08, 0.06, 0.06), vec3(0.03, 0.02, 0.02), rockFbm);
    
    // Thermal crust glow along the edges of fissures
    float edgeGlow = exp(-fissureDist * 14.0) * 0.9;
    basaltCrust += vec3(0.8, 0.15, 0.02) * edgeGlow;
    
    // Combine crust and magma
    vec3 col = mix(basaltCrust, lavaColor * 1.8, lavaMask);
    
    // Flying incandescent ember sparks
    for (float i = 0.0; i < 28.0; i++) {
        float fi = i / 28.0;
        float sparkLife = fract(t * 1.4 + hash(vec2(i, 3.1)));
        vec2 sparkPos = hash2(vec2(i, 8.4)) * 2.0 - 1.0;
        sparkPos.y += sparkLife * 1.8 - 0.9;
        sparkPos.x += sin(sparkLife * 6.28 + i) * 0.15;
        float dSpark = length(uv - sparkPos);
        float spark = 0.003 / (dSpark + 0.003) * (1.0 - sparkLife);
        col += vec3(1.0, 0.7, 0.2) * spark * 0.7;
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.8 + 0.3 * glow);
    
    // Vignette
    col *= 1.0 - dot(uv * 0.6, uv * 0.6);
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}