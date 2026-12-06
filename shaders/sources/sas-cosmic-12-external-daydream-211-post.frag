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

uniform sampler2D u_depthTex;




uniform float chromaticAberration;
uniform float bloom;
uniform float distortion;
uniform float glitchAmount;


// Noise functions for distortion
float random(vec2 st) {
    return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    
    float a = random(i);
    float b = random(i + vec2(1.0, 0.0));
    float c = random(i + vec2(0.0, 1.0));
    float d = random(i + vec2(1.0, 1.0));
    
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

// Bloom effect
vec3 applyBloom(vec3 color, vec2 uv) {
    if (bloom <= 0.0) return color;
    
    const int samples = 16;
    vec3 bloomColor = vec3(0.0);
    float radius = bloom * 0.01;
    
    for (int i = 0; i < samples; i++) {
        float angle = 6.28318530718 * float(i) / float(samples);
        vec2 offset = vec2(cos(angle), sin(angle)) * radius;
        bloomColor += texture(u_depthTex, uv + offset).rgb;
    }
    
    bloomColor /= float(samples);
    return mix(color, bloomColor, bloom * 0.5);
}

// Vignette effect
vec3 applyVignette(vec3 color, vec2 uv) {
    vec2 q = uv * (1.0 - uv.yx);
    float vig = q.x * q.y * 15.0;
    vig = pow(vig, 0.15);
    return color * vig;
}

// RGB split effect
vec3 applyRGBSplit(vec3 color, vec2 uv, float amount) {
    if (amount <= 0.0) return color;
    
    float split = amount * 0.01;
    float r = texture(u_depthTex, uv + vec2(split * 0.5, 0.0)).r;
    float g = texture(u_depthTex, uv).g;
    float b = texture(u_depthTex, uv - vec2(split * 0.3, 0.0)).b;
    return mix(color, vec3(r, g, b), amount);
}

void main() {
    // Apply distortion
    vec2 uv = (gl_FragCoord.xy / u_resolution);
    
    // Audio-reactive distortion
    float distortionAmount = distortion * (0.5 + u_bass * 0.5);
    
    // Add some noise-based distortion
    vec2 distortionUV = uv + vec2(
        noise(uv * 10.0 + u_time * 0.5) * 0.01 * distortionAmount,
        noise(uv * 10.0 + 10.0 + u_time * 0.5) * 0.01 * distortionAmount
    );
    
    // Chromatic aberration with audio reactivity
    vec2 chromaOffset = vec2(chromaticAberration * 0.01 * (1.0 + u_treble));
    float r = texture(u_depthTex, distortionUV + chromaOffset).r;
    float g = texture(u_depthTex, distortionUV).g;
    float b = texture(u_depthTex, distortionUV - chromaOffset).b;
    
    vec3 color = vec3(r, g, b);
    
    // Apply audio reactivity
    float audioLevel = (u_bass * 0.5 + u_mid * 0.3 + u_treble * 0.2) * 0.5;
    color.r += u_bass * 0.2;
    color.g += u_mid * 0.1;
    color.b += u_treble * 0.15;
    
    // Apply RGB split based on audio
    color = applyRGBSplit(color, distortionUV, glitchAmount * (0.5 + audioLevel));
    
    // Apply bloom
    color = applyBloom(color, uv);
    
    // Apply vignette
    color = applyVignette(color, uv);
    
    // Add subtle noise
    color += (random(uv * u_time) - 0.5) * 0.02 * (1.0 - glitchAmount);
    
    // Final color correction
    color = pow(color, vec3(1.0 / 2.2)); // Gamma correction
    
    fragColor = vec4(color, 1.0);
}