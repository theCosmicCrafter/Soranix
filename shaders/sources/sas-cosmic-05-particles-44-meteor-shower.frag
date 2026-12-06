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
// ☄️ Perseid Meteor Shower: High-Speed Fireballs & Ionization Trails
// -----------------------------------------------------------------------------

float hash(float n) { return fract(sin(n) * 43758.5453123); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453123); }

float mountainHeight(float x) {
    return sin(x * 1.8) * 0.16 + sin(x * 4.2 + 1.2) * 0.08 + sin(x * 9.5 + 2.5) * 0.04 - 0.42;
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
    float t = u_time * 1.2;
    
    // Dark twilight sky
    vec3 sky = mix(vec3(0.015, 0.03, 0.07), vec3(0.004, 0.007, 0.018), uv.y + 0.4);
    vec3 col = sky;
    
    // Pinpoint starfield
    if (uv.y > -0.42) {
        col += vec3(0.85, 0.92, 1.0) * stars(uv, 45.0) * 0.65;
        col += vec3(0.9, 0.95, 1.0) * stars(uv, 90.0) * 0.4;
    }
    
    // Radiant point in sky
    vec2 radiant = vec2(0.6, 0.45);
    
    // 8 Continuously staggered meteors (ALWAYS visible!)
    for (float i = 0.0; i < 8.0; i++) {
        float fi = i;
        float cycle = fract(t * 0.65 + fi * 0.125);
        
        // Active streak window
        if (cycle < 0.55) {
            float progress = cycle / 0.55;
            
            // Trajectory angle spreading out from radiant
            float angle = -2.35 + hash(fi * 17.3) * 0.85;
            vec2 dir = vec2(cos(angle), sin(angle));
            
            float startDist = 0.12 + hash(fi * 43.1) * 0.4;
            float streakLen = 0.65 + hash(fi * 71.9) * 0.35;
            
            vec2 startPos = radiant + dir * startDist;
            vec2 headPos = startPos + dir * (progress * streakLen);
            
            // Distance to trail segment
            vec2 pa = uv - startPos;
            vec2 ba = headPos - startPos;
            float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
            float dTrail = length(pa - ba * h);
            
            // Ionization green/white trail
            float trail = exp(-dTrail * 160.0) * pow(h, 2.5);
            vec3 trailCol = mix(vec3(0.2, 0.95, 0.4), vec3(1.0, 0.95, 0.8), pow(h, 5.0));
            col += trailCol * trail * 2.8;
            
            // Incandescent ablating fireball head
            float dHead = length(uv - headPos);
            col += vec3(1.0, 1.0, 1.0) * (0.0035 / (dHead + 0.003)) * 2.2;
        }
    }
    
    // Dark mountain silhouette
    float mHeight = mountainHeight(uv.x);
    if (uv.y < mHeight) {
        col = vec3(0.003, 0.005, 0.01);
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}