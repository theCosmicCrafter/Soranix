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

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    float curveR = sin(uv.x * 33.0 + u_time * 5.0) / 4.0;
    curveR += sin(uv.x * 16.6 + u_time * 5.0) / 4.0;
    curveR += sin(uv.x * 28.0 + u_time * 5.0) / 4.0;
    curveR /= 2.0;
    curveR = step(uv.y, curveR + 0.5);
    float curveG = sin(uv.x * 5.0 + u_time * 5.0) / 4.0;
    curveG += sin(uv.x * 10.0 + u_time * 5.0) / 4.0;
    curveG += sin(uv.x * 4.0 + u_time * 5.0) / 4.0;
    curveG /= 2.0;
    curveG = step(uv.y, curveG + 0.5);
    float curveB = sin(uv.x * 2.0 + u_time * 5.0) / 4.0;
    curveB += sin(uv.x * 4.0 + u_time * 5.0) / 4.0;
    curveB += sin(uv.x * 8.0 + u_time * 5.0) / 4.0;
    curveB /= 2.0;
    curveB = step(uv.y, curveB + 0.5);
    fragColor = vec4(curveR, curveG, curveB, 1.0);
}