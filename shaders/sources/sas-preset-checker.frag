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

// Checker.display.glsl
//
// Simple checkerboard pattern with 32-pixel squares.
//
// Red channel is 1 if x is in first half of a 32px block,
// Green channel is 1 if y is in first half of a 32px block.
// Blue is 0, alpha is fully opaque.

void main() {
    float checkerX = mod(gl_FragCoord.x, 32.0) < 16.0 ? 1.0 : 0.0;
    float checkerY = mod(gl_FragCoord.y, 32.0) < 16.0 ? 1.0 : 0.0;

    fragColor = vec4(checkerX, checkerY, 0.0, 1.0);
}