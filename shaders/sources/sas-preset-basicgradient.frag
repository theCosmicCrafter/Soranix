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

// BasicGradient.display.glsl
//
// Simple vertical gradient from bottom to top with non-linear color ramps.
//
// The red and blue channels fade with different powers for a subtle color variation.
// Green channel is linear from bottom to top.

void main() {
    float yNorm = gl_FragCoord.y / u_resolution.y;

    fragColor = vec4(
        pow(1.0 - yNorm, 0.5), // Red channel: fades with sqrt for smooth falloff
        yNorm,                 // Green channel: linear gradient upwards
        pow(1.0 - yNorm, 1.5), // Blue channel: fades faster for contrast
        1.0                    // Opaque alpha
    );
}