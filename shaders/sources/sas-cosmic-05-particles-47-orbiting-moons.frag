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
// 🪐 3D Ringed Gas Giant with Textured Orbiting Moons & Cast Eclipse Shadows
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
    float t = u_time * 0.35;
    
    vec3 col = vec3(0.004, 0.006, 0.012);
    col += vec3(0.8, 0.9, 1.0) * stars(uv, 45.0) * 0.6;
    col += vec3(0.9, 0.95, 1.0) * stars(uv, 90.0) * 0.35;
    
    vec3 sunDir = normalize(vec3(1.2, 0.35, 0.8));
    
    vec3 planetCenter = vec3(0.0, 0.0, 0.0);
    float planetR = 0.44;
    float dPlanet = length(uv - planetCenter.xy);
    
    // Moons with orbits
    float a1 = t * 1.4;
    vec3 moon1 = vec3(cos(a1) * 0.78, sin(a1) * 0.22, sin(a1) * 0.78);
    float rMoon1 = 0.04;
    
    float a2 = t * 0.8 + 2.4;
    vec3 moon2 = vec3(cos(a2) * 1.15, sin(a2) * 0.3, sin(a2) * 1.15);
    float rMoon2 = 0.055;
    
    // Gas giant surface
    if (dPlanet < planetR) {
        float z = sqrt(planetR * planetR - dPlanet * dPlanet);
        vec3 pNormal = normalize(vec3(uv.x, uv.y, z));
        
        float lat = pNormal.y * 14.0 + sin(pNormal.x * 4.0 + t * 0.3) * 0.25;
        float bandNoise = noise(vec2(lat, pNormal.x * 2.0));
        
        vec3 bandCol1 = vec3(0.85, 0.65, 0.45);
        vec3 bandCol2 = vec3(0.55, 0.32, 0.22);
        vec3 surfaceCol = mix(bandCol1, bandCol2, smoothstep(0.3, 0.7, bandNoise));
        
        float diff = max(dot(pNormal, sunDir), 0.0);
        float rim = pow(1.0 - max(pNormal.z, 0.0), 3.0) * 0.5;
        vec3 planetLighting = surfaceCol * diff + vec3(0.4, 0.6, 0.9) * rim;
        
        // Cast shadow of Moon 1
        vec2 sPos1 = moon1.xy - sunDir.xy * (moon1.z - z) * 0.35;
        if (moon1.z > 0.0 && length(uv - sPos1) < rMoon1 * 1.2) {
            planetLighting *= 0.15;
        }
        
        col = planetLighting;
    }
    
    // Rings
    vec2 ringUV = uv;
    ringUV.y *= 3.4;
    ringUV = rot(0.2) * ringUV;
    float rRing = length(ringUV);
    
    if (rRing > 0.58 && rRing < 1.1) {
        float cassini = smoothstep(0.78, 0.8, rRing) * (1.0 - smoothstep(0.82, 0.84, rRing));
        float ringAlpha = 0.75 * (1.0 - cassini * 0.95);
        
        float inPlanetShadow = step(ringUV.y, 0.0) * (1.0 - smoothstep(planetR * 0.8, planetR * 1.1, abs(ringUV.x)));
        ringAlpha *= (1.0 - inPlanetShadow * 0.85);
        
        vec3 ringCol = vec3(0.85, 0.78, 0.65) * ringAlpha;
        if (dPlanet >= planetR || ringUV.y < 0.0) {
            col = mix(col, ringCol, ringAlpha * 0.85);
        }
    }
    
    // Foreground moons
    if (length(uv - moon1.xy) < rMoon1 && moon1.z > 0.0) {
        float mz = sqrt(rMoon1 * rMoon1 - pow(length(uv - moon1.xy), 2.0));
        vec3 mn = normalize(vec3(uv - moon1.xy, mz));
        col = vec3(0.75, 0.85, 0.95) * max(dot(mn, sunDir), 0.0);
    }
    if (length(uv - moon2.xy) < rMoon2 && moon2.z > 0.0) {
        float mz = sqrt(rMoon2 * rMoon2 - pow(length(uv - moon2.xy), 2.0));
        vec3 mn = normalize(vec3(uv - moon2.xy, mz));
        col = vec3(0.95, 0.65, 0.25) * max(dot(mn, sunDir), 0.0);
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}