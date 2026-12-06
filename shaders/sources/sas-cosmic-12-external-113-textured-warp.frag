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

void main() {
    vec2 uv1 = gl_FragCoord.xy / u_resolution.xy;
    vec2 uv2 = uv1;
    uv1 *= 2.0;
    uv1.y += sin(uv1.x * 3.0) * 0.1;
    uv2 *= 3.0;
    uv2.x += sin(uv2.y * 3.0) * 0.2;
    uv1.x += sin(u_time * 2.0);
    uv2.y += sin(u_time * 2.0 - 0.5);
    vec4 texA = texture(u_depthTex, uv1);
    vec4 texB = texture(u_depthTex, uv2);
    fragColor = mix(texA, texB, 0.5);
}