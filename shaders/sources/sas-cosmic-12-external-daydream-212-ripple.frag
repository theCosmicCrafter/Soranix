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


// Ripple function
float ripple(vec2 uv, vec2 center, float speed, float frequency, float amplitude) {
    float dist = distance(uv, center);
    return sin(dist * frequency - u_time * speed) * amplitude;
}

void main() {
    vec2 uv = (gl_FragCoord.xy / u_resolution);
    
    // Calculate ripple effect
    float effect = ripple(uv, u_mouse, 4.0, 20.0, 0.05);
    
    // Base color with ripple distortion
    vec3 color = vec3(0.2, 0.5, 0.9);
    color += effect;
    
    fragColor = vec4(color, 1.0);
}