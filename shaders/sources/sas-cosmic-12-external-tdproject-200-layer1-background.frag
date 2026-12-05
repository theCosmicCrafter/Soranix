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
// Layer 1: Background Procedural Rainbow Tunnel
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

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;
    vec2 p = uv * 2.5;
    float angle = atan(p.y, p.x);
    float radius = length(p);
    float t = u_time;
    
    // Primary rainbow rings
    float ringSpeed = t * 0.4 + u_bass * 3.0;
    float ringIdx = fract(radius * 6.0 - ringSpeed + angle * 0.3);
    vec3 ringCol = paletteColor(ringIdx) * (1.0 + u_bass * 1.0 + u_intensity * 0.5);
    
    // Secondary rings
    float ringIdx2 = fract(radius * 3.0 + ringSpeed * 0.7 + angle * 0.2);
    vec3 ringCol2 = paletteColor(ringIdx2 + 0.5) * (0.5 + u_mid * 0.5);
    
    // Spiral stripes
    float spiral = abs(fract(angle * 12.0 + radius * 2.0 - t * 0.2) - 0.5);
    float stripe = smoothstep(0.0, 0.08, spiral);
    vec3 stripeCol = paletteColor(fract(angle * 0.5 + t * 0.08)) * (0.6 + u_treble * 0.75);
    
    vec3 col = mix(ringCol, ringCol2, 0.3);
    col = mix(col, stripeCol, stripe * 0.4);
    
    float pulse = 1.0 + u_intensity * 0.6 + u_bass * 0.4 + u_treble * 0.25;
    col *= pulse;
    
    float depthFade = smoothstep(0.0, 3.0, radius);
    col *= 1.0 - depthFade * 0.15;
    
    float centerGlow = exp(-radius * radius * 4.0) * (0.25 + u_intensity * 0.5);
    col += paletteColor(t * 0.15) * centerGlow * 0.6;
    
    float sparkle = hash1(floor(radius * 20.0) + floor(angle * 10.0) + floor(t * 2.0));
    float sparkleVis = smoothstep(0.85, 1.0, sparkle) * smoothstep(0.5, 0.0, abs(fract(radius * 6.0 - ringSpeed) - 0.5));
    col += vec3(0.5, 0.45, 0.35) * sparkleVis * (0.25 + u_treble * 0.35);
    
    fragColor = vec4(col, 1.0);
}