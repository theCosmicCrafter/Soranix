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

uniform vec2 resolution;



uniform float effectSpeed;
uniform float colorShift;


// 2D Random
float random (in vec2 st) {
    return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
}

// 2D Noise based on Morgan McGuire @morgan3d
float noise (in vec2 st) {
    vec2 i = floor(st);
    vec2 f = fract(st);
    
    // Four corners in 2D of a tile
    float a = random(i);
    float b = random(i + vec2(1.0, 0.0));
    float c = random(i + vec2(0.0, 1.0));
    float d = random(i + vec2(1.0, 1.0));
    
    // Smooth Interpolation
    vec2 u = f*f*(3.0-2.0*f);
    
    // Mix 4 coorners percentages
    return mix(a, b, u.x) +
            (c - a)* u.y * (1.0 - u.x) +
            (d - b) * u.x * u.y;
}

// Function to create a circle with smooth edges
float circle(vec2 uv, vec2 pos, float rad, float blur) {
    float d = length(uv - pos);
    return smoothstep(rad, rad - blur, d);
}

// Audio-reactive plasma effect
void main() {
    // Normalized pixel coordinates (from 0 to 1)
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    
    // Center coordinates (-0.5 to 0.5)
    vec2 pos = uv - 0.5;
    pos.x *= resolution.x / resolution.y;  // Correct for aspect ratio
    
    // Audio reactivity
    float audioLevel = u_bass * 0.5 + u_mid * 0.3 + u_treble * 0.2;
    float audioPulse = smoothstep(0.2, 0.8, audioLevel);
    
    // Time with speed control
    float t = u_time * effectSpeed * 0.5;
    
    // Plasma pattern 1 - Circular waves
    float c1 = 0.0;
    float radius = length(pos) * 2.0;
    c1 = sin(radius * 20.0 - t * 2.0) * 0.5 + 0.5;
    
    // Plasma pattern 2 - Angular
    float angle = atan(pos.y, pos.x);
    float c2 = sin(angle * 10.0 + t * 1.5) * 0.5 + 0.5;
    
    // Plasma pattern 3 - Noise
    float c3 = noise(pos * 5.0 + t * 0.5);
    
    // Combine patterns with audio influence
    float pattern = sin((c1 * 2.0 + c2 * 1.5 + c3 * 1.0) * 3.14159 + t) * 0.5 + 0.5;
    
    // Audio-reactive pulsing
    pattern *= 0.8 + audioPulse * 0.5;
    
    // Color mapping with audio-reactive hue shift
    float hue = pattern * 6.28318 + t * 0.5 + colorShift * 6.28318;
    vec3 color = 0.5 + 0.5 * cos(hue + vec3(0.0, 2.094, 4.188));
    
    // Audio-reactive brightness and contrast
    color = mix(color, vec3(1.0), u_bass * 0.3);
    color = mix(vec3(0.5), color, 1.0 + u_mid * 0.5);
    
    // Add some subtle noise
    color += (random(uv + t) - 0.5) * 0.05 * (1.0 - u_treble);
    
    // Audio-reactive circles
    vec2 pulsePos = vec2(sin(t * 0.3), cos(t * 0.2)) * 0.3;
    float pulse = circle(pos, pulsePos, 0.1 + u_bass * 0.2, 0.05);
    color = mix(color, vec3(1.0, 0.5, 0.2), pulse * u_bass * 0.5);
    
    // Vignette
    float vignette = 1.0 - length(pos) * 0.7;
    color *= vignette * vignette;
    
    // Output to screen with gamma correction
    fragColor = vec4(pow(color, vec3(1.0/2.2)), 1.0);
}